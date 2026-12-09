# System Architecture: Ad-Auction & Network Interference Simulator

> **Tài liệu thiết kế hệ thống (System Design Doc)**  
> **Mục tiêu:** Định nghĩa rõ luồng dữ liệu, ranh giới giữa các module (*Contract-First*), cấu trúc lưu trữ và chiến lược tối ưu hiệu năng để 2 thành viên (**DS** và **CS + Math**) có thể phát triển song song và tích hợp liền mạch.

---

## 1. Triết lý thiết kế (Architectural Principles)

1. **Contract-First & Decoupled Pipeline:** Hệ thống được tách làm 2 giai đoạn độc lập giao tiếp qua tầng lưu trữ **Partitioned Parquet**:
   * **Online / Simulation Tier (cả 2 người, xem [project-plan.md](project-plan.md)):** Sinh dữ liệu, chạy đấu giá, điều tiết ngân sách và ghi log theo batch.
   * **Offline / Analytics Tier (DS):** Đọc log trực tiếp từ đĩa bằng DuckDB/Polars (out-of-core), tính toán các estimator nhân quả và vẽ biểu đồ.
2. **In-Process Execution cho vòng lặp lõi:** Để đạt thông lượng hàng trăm nghìn đến $10^6$ phiên đấu giá/giây, Simulation Engine và các thuật toán Bidding/Pacing chạy trong **cùng một process** (tránh chi phí serialize/network của RPC trên từng phiên đấu giá).
3. **Deterministic Replay (Tái lập tuyệt đối):** Mọi nguồn sinh số ngẫu nhiên (Traffic, SVD noise, Click realization, Bandits) đều phải nhận nhánh seed độc lập từ một `master_seed` duy nhất. Cùng 1 file `config.yaml` phải xuất ra kết quả giống hệt nhau trên mọi máy.

---

## 2. Sơ đồ kiến trúc tổng thể (High-Level Architecture)

```text
                       ┌──────────────────────────┐
                       │       config.yaml        │
                       │ (Market, Auction, Exp)   │
                       └────────────┬─────────────┘
                                    │
                                    ▼
┌───────────────────────────────────────────────────────────────────────────┐
│                    MONTE CARLO RUNNER (CLI / Concurrency)                 │
│                 (Chạy song song 50–100 seeds trên đa nhân CPU)            │
└───────────────────────────────────┬───────────────────────────────────────┘
                                    │ (Mỗi worker chạy 1 seed độc lập)
                                    ▼
┌───────────────────────────────────────────────────────────────────────────┐
│                         SIMULATION ENGINE (DS + CS&M)                     │
│                                                                           │
│  ┌────────────────────┐      ┌──────────────────────┐                     │
│  │  Market Generator  │      │   Traffic Generator  │                     │
│  │ (SVD: R = U V^T+e) │      │ (Non-homog. Poisson) │                     │
│  └─────────┬──────────┘      └──────────┬───────────┘                     │
│            │ (Embeddings & Clusters)    │ (Event: timestamp, user_id)     │
│            └──────────────┬─────────────┘                                 │
│                           ▼                                               │
│                ┌─────────────────────┐                                    │
│                │  Treatment Router   │◄── Naive / Cluster / Switchback    │
│                │ (Gán treatment_arm) │    / Budget-Split                  │
│                └──────────┬──────────┘                                    │
│                           ▼                                               │
│                ┌─────────────────────┐                                    │
│                │ Synthetic CTR Lift  │◄── Treatment: CTR x 1.05           │
│                │ (hệ số cố định)     │                                    │
│                └──────────┬──────────┘                                    │
│                           ▼                                               │
│  ┌─────────────────────────────────────────────────────────────────────┐  │
│  │                AUCTION & OPTIMIZATION LAYER (CS + Math)             │  │
│  │  1. Pacing (PID / Dual Mirror) ──► 2. Bid Shading (UCB, optional)   │  │
│  │  3. Clearing (FPA / GSP + Reserve)                                  │  │
│  └────────────────────────┬────────────────────────────────────────────┘  │
│                           ▼                                               │
│                ┌─────────────────────┐                                    │
│                │ Batch Parquet Writer│ (Buffer 100k rows -> Flush to disk)│
│                └──────────┬──────────┘                                    │
└───────────────────────────┼───────────────────────────────────────────────┘
                            │
                            ▼
┌───────────────────────────────────────────────────────────────────────────┐
│                   COLUMNAR STORAGE (CS 544 — Parquet)                     │
│                 data/exp_id={exp}/seed={s}/part-0.parquet                 │
└───────────────────────────┬───────────────────────────────────────────────┘
                            │ (Zero-copy / Out-of-core Scan)
                            ▼
┌───────────────────────────────────────────────────────────────────────────┐
│           CAUSAL INFERENCE & ANALYTICS SUITE (DS — Econometrics)          │
│                                                                           │
│  ┌────────────────┐  ┌─────────────────────┐  ┌────────────────────────┐  │
│  │ DuckDB / Polars│─►│ Sanity & GroundTruth│─►│ Estimators & Inference │  │
│  │  Aggregations  │  │ - SRM Check (Chi2)  │  │ - 4 Designs + CUPED    │  │
│  │                │  │ - True ATE (100% T) │  │ - Block Bootstrap / CI │  │
│  └────────────────┘  └─────────────────────┘  └───────────┬────────────┘  │
└───────────────────────────────────────────────────────────┼───────────────┘
                                                            ▼
                                            ┌───────────────────────────────┐
                                            │  Technical Report & Figures   │
                                            │  (Quarto / Markdown + Plots)  │
                                            └───────────────────────────────┘
```

---

## 3. Vòng đời của một phiên đấu giá (Single-Auction Lifecycle)

Tại mỗi sự kiện người dùng truy cập ở thời điểm $t \in [0, 86400]$:

1. **Event Arrival:** Traffic Generator sinh ra `(timestamp, user_id)` theo tiến trình Poisson không đồng nhất (ban ngày lưu lượng cao, ban đêm thấp).
2. **Treatment Routing:** Treatment Router xác định `treatment_arm` $\in \{0, 1\}$ dựa trên chế độ thí nghiệm đang chạy:
   * `naive_user`: Hash theo `user_id`.
   * `cluster`: Tra cứu theo `user_cluster` hoặc cụm nhà quảng cáo.
   * `switchback`: Xác định theo khung giờ $\lfloor t / T \rfloor$ với $T \in \{1\text{h}, 4\text{h}, 12\text{h}\}$.
   * `budget_split`: Chia đôi ngân sách $B_i$ của từng nhà quảng cáo thành $B_i^{(0)} = 0.5 B_i$ và $B_i^{(1)} = 0.5 B_i$ hoạt động trên 2 ví độc lập.
3. **CTR Computation:**
   * Lấy embedding của User và Advertiser, tính CTR nền $p_{u,a}$ từ ma trận hạng thấp $R = U V^T$.
   * Nếu `treatment_arm = 1` thì $p_{u,a} \leftarrow \min(1, (1 + \text{lift}) \cdot p_{u,a})$ với lift cố định (mặc định $0.05$). Đây là `true_ctr`, đồng thời là tín hiệu nhà quảng cáo dùng để đặt giá.
4. **Bidding, Pacing & Shading:**
   * Mỗi nhà quảng cáo $a$ còn ngân sách ($B_a(t) > 0$) tính giá trị kỳ vọng $v_{u,a} = \text{value}_a \cdot p_{u,a}$.
   * Áp dụng hệ số điều tiết ngân sách $\mu_a(t)$ (từ PID hoặc Dual Mirror Descent) và hệ số hạ giá thầu $\alpha_{u,a}$ (từ UCB, tùy chọn, chỉ với First-Price Auction) để tạo ra giá thầu cuối cùng $b_{u,a}$.
5. **Auction Clearing:**
   * Lọc các giá thầu vượt qua giá sàn (*Reserve Price*).
   * Xác định người thắng `winner_id` và giá thực trả `clearing_price` (FPA: trả đúng $b_{(1)}$; GSP: trả $b_{(2)}$).
6. **Outcome Realization & State Update:**
   * Rút thăm hành vi click thực tế `clicked` $\sim \text{Bernoulli}(\text{true\_ctr}_{u,a})$.
   * Trừ ngân sách `remaining_budget` của `winner_id`, cập nhật trạng thái cho thuật toán Pacing và UCB.
7. **Buffered Logging:** Đẩy bản ghi vào bộ đệm RAM; khi đủ kích thước batch (ví dụ: $100{,}000$ dòng), ghi nén xuống file Parquet.

---

## 4. Hợp đồng Dữ liệu (Data Contracts)

### 4.1. Input Contract (`config.yaml`)
Mọi kịch bản thực nghiệm đều được điều khiển bằng file YAML chuẩn hóa, không hardcode tham số trong code:

```yaml
experiment:
  exp_id: "budget_split_tight_fpa"
  design: "budget_split"        # naive_user | cluster | switchback | budget_split | global_control | global_treatment
  switchback_window_sec: 14400  # Dùng cho switchback (4h)
  num_seeds: 50                 # Monte Carlo seeds, seed s chạy từ 1 đến num_seeds

market:
  num_users: 50000
  num_advertisers: 200
  latent_dim: 16                # Hạng k của ma trận SVD (U V^T)
  num_clusters: 10              # Số cụm cạnh tranh
  budget_regime: "tight"        # loose | medium | tight
  total_auctions_per_day: 1000000

auction:
  mechanism: "first_price"      # first_price | gsp
  reserve_price: 0.05
  pacing_algo: "dual_mirror"    # none | pid | dual_mirror
  bid_shading: "none"           # none | ucb (tùy chọn, chỉ dùng với first_price)

ctr:
  treatment_lift: 0.05          # Treatment nhân true_ctr với (1 + lift)

output:
  base_dir: "data/"
  batch_size: 100000
  compression: "snappy"
```

### 4.2. Output Storage Contract (`auction_logs.parquet`)
Dữ liệu được phân vùng theo cấu trúc Hive-style để DuckDB/Polars chỉ đọc đúng phần cần thiết (*Partition Pruning*):

```text
data/
└── exp_id=budget_split_tight_fpa/
    ├── seed=1/
    │   └── part-0.parquet
    ├── seed=2/
    │   └── part-0.parquet
    └── ...
```

**Schema cố định (11 cột, tối ưu kiểu dữ liệu nhỏ nhất có thể):**
* `timestamp` (`int64`), `auction_id` (`int64`)
* `user_id` (`int32`), `user_cluster` (`int16`), `treatment_arm` (`int8`)
* `winner_id` (`int32`), `winning_bid` (`float32`), `clearing_price` (`float32`)
* `true_ctr` (`float32`), `clicked` (`int8`), `remaining_budget` (`float32`)

---

## 5. Ranh giới Module & Giao diện Code (Interface Boundaries)

Để tránh xung đột git khi 2 người làm song song, quyền sở hữu được chia **theo từng file** (một thư mục có thể có file của cả 2 người). Bảng chi tiết và chữ ký hàm nằm trong [project-plan.md](project-plan.md).

| Module | Thư mục | Chủ sở hữu | Interface đầu vào / đầu ra |
| :--- | :--- | :--- | :--- |
| **Simulator, runner** | `engine/simulator.py`, `engine/runner.py` | CS + Math | Đọc `config.yaml`, gọi các hàm của 2 bên, xuất file `.parquet` qua writer. |
| **Auctions, pacing, shading** | `algorithms/` (trừ `market.py`) | CS + Math | Hàm thuần túy: `Auction.clear()`, `Pacer.update()`, `Bidder.shade()`. Không tự đọc/ghi file. |
| **Market, traffic, router, writer** | `algorithms/market.py`, `engine/traffic.py`, `engine/router.py`, `engine/writer.py` | DS | `generate_market()`, `generate_arrivals()`, `assign_arm()`, `ParquetWriter`. |
| **Causal Analytics** | `analytics/` | DS | Chỉ đọc từ thư mục `data/` qua DuckDB/Polars. Không import code từ `engine/` hay `algorithms/`. |

---

## 6. Chiến lược Hiệu năng, Kiểm thử & Tái lập

* **Giới hạn bộ nhớ (Memory Budget):** Mỗi worker xử lý 1 seed không được vượt quá 512 MB RAM nhờ cơ chế ghi Parquet theo batch $100{,}000$ dòng (ước tính $\sim 10\text{–}15\text{ MB}$/seed trên đĩa cứng, tổng 100 seeds chỉ tốn $\sim 1.5\text{ GB}$).
* **Benchmark bắt buộc:** Đo *Throughput* (auctions/giây) và *Peak RAM* của Simulation Engine.
* **Kiểm thử tự động (CI/CD qua GitHub Actions):**
  1. `test_deterministic_replay`: Chạy cùng 1 seed 2 lần, kiểm tra hash của file Parquet đầu ra phải khớp 100%.
  2. `test_auction_math`: Kiểm tra tính đúng đắn của giá thanh toán FPA, GSP và Reserve Price.
  3. `test_srm_sanity`: Kiểm tra tỷ lệ chia nhóm Control/Treatment bằng kiểm định $\chi^2$ ($p > 0.001$) để đảm bảo không có lỗi ở Treatment Router.
* **Đóng gói 1 lệnh:** Toàn bộ pipeline từ build môi trường, chạy mô phỏng, tính toán thống kê đến xuất báo cáo được điều phối qua `Dockerfile` và `Makefile` (`make reproduce`).