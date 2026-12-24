# System Architecture

Thiết kế kỹ thuật. Mục tiêu, phân công và roadmap nằm ở [project-plan.md](project-plan.md). Đây là thiết kế dự kiến, phần code chưa được viết.

## 1. Nguyên tắc

- **Hai tầng tách nhau:** simulator ghi Parquet, analytics chỉ đọc từ `data/`, không import code simulator.
- **Một process cho vòng lặp lõi:** ngân sách khiến các auction phụ thuộc tuần tự, không gọi RPC trên từng auction.
- **Lõi chỉ cần numpy:** `algorithms/` và `engine/` (trừ writer, runner) chạy được cả trong trình duyệt bằng Pyodide. Numba là tùy chọn.
- **Tái lập:** mọi RNG tách từ `master_seed` bằng `numpy.random.SeedSequence.spawn`, không phụ thuộc thứ tự worker.

## 2. Sơ đồ kiến trúc

### 2.1 Toàn hệ thống

Màu xanh là phần của DS, màu cam là phần của CM.

```mermaid
flowchart TD
    cfg["config.yaml"] --> runner["engine/runner.py<br/>chạy nhiều seed"]

    subgraph sim["Tầng mô phỏng"]
        runner --> market["algorithms/market.py<br/>embedding, segment, value, lift"]
        runner --> traffic["engine/traffic.py<br/>arrivals theo giờ"]
        market --> router["engine/router.py<br/>gán arm và ví theo thiết kế"]
        traffic --> router
        router --> core["engine/simulator.py<br/>vòng lặp đấu giá"]
        runner -. "budget sau calibration" .-> core
        core <--> pacing["algorithms/pacing.py<br/>PID (Dual Mirror Descent: stretch)"]
        core <--> auction["algorithms/auction.py<br/>first-price, reserve"]
        core --> writer["engine/writer.py"]
    end

    writer --> data[("data/<br/>metrics.parquet")]

    subgraph ana["Tầng phân tích"]
        data --> truth["Ground truth<br/>global T so với global C"]
        data --> est["4 estimators<br/>CI, bootstrap, CUPED"]
        truth --> decide["Tỉ lệ quyết định ship sai"]
        est --> decide
    end

    decide --> report["report/<br/>Technical report"]
    decide --> web["frontend/<br/>Web app tĩnh, đọc JSON"]

    classDef ds fill:#dbeafe,stroke:#1d4ed8,color:#111
    classDef cm fill:#ffedd5,stroke:#c2410c,color:#111
    class market,traffic,router,writer,truth,est,decide,report,web ds
    class runner,core,pacing,auction cm
```

### 2.2 Vòng đời một auction

```mermaid
flowchart TD
    a["User đến lúc t"] --> b["Lấy danh sách advertiser dự auction<br/>segment của user, cộng leak"]
    b --> c["CTR từ embedding<br/>nhân 1 + lift nếu advertiser đang ở treatment"]
    c --> d["Giá thầu = mu x value x CTR"]
    d --> e{"Ví còn tiền và<br/>thầu từ reserve trở lên?"}
    e -- "không ai" --> g["Không có người thắng"]
    e -- "có" --> f["Người thầu cao nhất thắng<br/>trả đúng giá thầu"]
    f --> h["Trừ ví, rút thăm click"]
    h --> i["Pacing cập nhật mu"]
    g --> j["Cộng dồn vào metrics"]
    i --> j
```

### 2.3 Vì sao bias xảy ra

```mermaid
flowchart LR
    t["Auction của Treatment<br/>CTR cao hơn, thầu cao hơn"] --> w[("Ví chung của advertiser")]
    c["Auction của Control"] --> w
    w --> x["Treatment tiêu nhiều hơn,<br/>Control còn ít tiền hơn"]
    x --> y["Chênh lệch đo được<br/>không phải lift thật"]
```

Budget-Split cắt đường này bằng cách cho mỗi arm một ví riêng.

Trước vòng chính, runner chạy một lần không giới hạn ngân sách (calibration) để suy ra budget của từng advertiser.

### 2.4 Experiment service (sau Mốc 2)

```mermaid
flowchart LR
    client["Client hoặc web"] -- "POST /runs" --> api["service/api<br/>FastAPI"]
    api --> db[("Postgres<br/>runs, jobs, results")]
    worker["service/worker"] -- "nhận job" --> db
    worker --> sim["run_experiment(cfg)"]
    sim --> worker
    worker -- "ghi kết quả" --> db
    client -- "GET /runs/id" --> api
```

- Run chạy lâu nên `POST /runs` trả `run_id` ngay, trạng thái là `queued`, `running`, `done`, `failed`.
- Worker nhận job bằng `SELECT ... FOR UPDATE SKIP LOCKED`, không cần thêm message broker. Job quá hạn heartbeat được nhận lại, tối đa 3 lần.
- Khóa cache là hash của config đã chuẩn hóa (gồm `master_seed`) và phiên bản code.
- `POST` cần API key đọc từ biến môi trường, giới hạn `auctions_per_day`, số seed và số run đang chạy.
- Service chỉ gọi `run_experiment(cfg)`, không chứa logic mô phỏng.

## 3. Mô hình thị trường

- User và advertiser có embedding hạng thấp. CTR nền lấy từ $U V^T$, đưa về miền xác suất (trung bình khoảng 0,05).
- Mỗi advertiser thuộc một segment. User có segment nhà. Advertiser dự auction của segment mình, và với xác suất `leak` dự auction của segment khác.
- `value` là giá trị mỗi click. Giá thầu mỗi impression: $b_a = \mu_a \cdot \text{value}_a \cdot p_{u,a}$ với $\mu_a \in (0, 1]$ là pacing multiplier.
- First-price: người thắng trả giá thầu của mình, trừ ví ngay khi hiển thị. Thầu dưới `reserve_price` bị loại.
- **Treatment:** CTR của advertiser $a$ nhân $(1 + \text{lift}_a)$, với $\text{lift}_a$ đều trong $[-0{,}10;\ 0{,}20]$, cố định cho mỗi market.

### 3.1 Model CTR làm thuật toán mới (sau Mốc 2)

Simulator tách hai đại lượng: `true_ctr` (chỉ thị trường biết, dùng để rút click) và `pred_ctr` (sàn dự đoán, dùng để đặt giá và chọn người thắng).

| Arm | Model | Học từ đâu |
| :--- | :--- | :--- |
| Control | CTR trung bình mỗi advertiser, có làm trơn | Click log pre-period |
| Treatment | Logistic matrix factorization | Cùng click log đó |

- Ở chế độ này treatment **không đổi `true_ctr`**. Lift chỉ đến từ việc chọn người thắng khác đi.
- Pre-period có một phần nhỏ auction chọn advertiser ngẫu nhiên, để log không chỉ chứa người đã thắng.
- **Cỡ market:** các lần chạy có model CTR dùng `num_users: 2000` và `latent_dim: 4`. Các lần chạy `synthetic_lift` giữ 50.000 user và 16 chiều. Lý do: với 100.000 auction mỗi ngày, 50.000 user thì mỗi người có chưa tới 1 click trong 5 ngày, model không học được gu. 2.000 user thì khoảng 15 click mỗi người.
- Hai cỡ market là hai bộ kết quả riêng, không trộn vào cùng một bảng. Lần chạy có model cần ground truth của chính cỡ đó.
- Xác suất của matrix factorization được chỉnh lại (hai tham số) trên một ngày không dùng để train, vì đấu giá hay chọn trúng quảng cáo bị đoán cao.
- Model đóng băng trong thời gian thí nghiệm, không train lại.
- Vì giá thầu phụ thuộc `pred_ctr`, model đoán cao sẽ làm revenue tăng giả. Luôn báo cáo kèm calibration và giá trị advertiser nhận được (value x click).
- Chế độ `synthetic_lift` giữ lại để kiểm tra pipeline, vì lift của nó biết trước. Ở chế độ này `pred_ctr` bằng `true_ctr` đã nhân `(1 + lift)` cho advertiser ở treatment, và click rút từ chính giá trị đó.

## 4. Thiết kế thí nghiệm

| `design` | Đơn vị randomize | Cách áp treatment |
| :--- | :--- | :--- |
| `global_control`, `global_treatment` | cả thị trường | Ground truth |
| `naive_user` | user | Arm theo hash của user, hai arm chung ví |
| `cluster` | segment của advertiser | Advertiser thuộc segment treatment dùng CTR treatment trong mọi auction |
| `switchback` | (ngày, khung giờ) | Cả thị trường đổi arm theo khung `T`, gán ngẫu nhiên |
| `budget_split` | bucket user | 2 bucket, mỗi advertiser 2 ví chia theo tỉ lệ traffic của bucket, random bucket nhận treatment |

Estimand là lift tương đối của revenue per auction: global treatment so với global control trên cùng market và cùng arrivals.

**Quyết định sai:** quyết định ship theo thí nghiệm (cận dưới của CI trên 0,5% thì ship) khác với quyết định theo lift thật (trên 0,5% thì ship). Mốc nằm ở `SHIP_THRESHOLD` trong `analytics/inference.py`.

## 5. Contract

### 5.1 `config.yaml`

```yaml
experiment:
  design: budget_split          # global_control | global_treatment | naive_user | cluster | switchback | budget_split
  switchback_window_sec: 14400
  master_seed: 42
  num_seeds: 50

market:
  num_users: 50000              # 2000 khi dùng model CTR, xem mục 3.1
  num_advertisers: 200
  latent_dim: 16                # 4 khi dùng model CTR
  num_segments: 20
  leak: 0.01                    # chạy thêm 0.03 và 0.1
  lift_low: -0.10
  lift_high: 0.20

traffic:
  auctions_per_day: 100000
  pre_days: 7
  experiment_days: 14

auction:
  mechanism: first_price
  reserve_price: 0.0
  pacing: pid                   # none | pid | dual_mirror
  budget_ratio: 0.4             # loose 2.0 | medium 1.0 | tight 0.4, nhân với chi tiêu không giới hạn
  budget_noise: 0.0             # 0: ví đúng bằng hệ số x mức tiêu cũ. 0.5: ví lệch chừng 50%, tổng tiền giữ nguyên
  budget_mix: 0.0               # phần tiền chia đều cho mọi advertiser. 0: theo mức tiêu cũ, 1: ai cũng bằng nhau, tổng tiền giữ nguyên

output:
  base_dir: data/
  raw_log: false
```

### 5.2 Output `metrics.parquet`

Một dòng cho mỗi tổ hợp khóa, đã cộng dồn, đủ cho mọi estimator mà không phải lưu hàng tỉ auction.

Đường dẫn: `data/design={design}/budget={ratio}/seed={s}/metrics.parquet`

Batch có `budget_noise` hoặc `budget_mix` khác 0 thì ghi vào `base_dir` riêng (ví dụ `data/noise_0.5/`), vì đường dẫn không có chỗ cho hai số này.

Với `switchback`, dùng tên thư mục `switchback_1h`, `switchback_4h`, `switchback_12h` thay cho `switchback` để các khung giờ không ghi đè nhau (config vẫn ghi `design: switchback` kèm `switchback_window_sec`).

| Cột | Kiểu | Ý nghĩa |
| :--- | :--- | :--- |
| `day` | int16 | Âm là pre-period, từ 0 là thí nghiệm |
| `hour` | int8 | 0 đến 23 |
| `arm` | int8 | Arm của auction. Với `cluster` là arm của advertiser thắng |
| `user_bucket` | int16 | hash(user) mod 100 |
| `adv_segment` | int16 | Segment của advertiser thắng, -1 nếu không ai thắng |
| `auctions` | int64 | Số auction |
| `revenue` | float64 | Tổng tiền trả |
| `clicks` | int64 | Tổng click |

`raw_log: true` ghi thêm log từng auction cho một seed để debug.

### 5.3 Chữ ký hàm

```python
# DS
generate_market(cfg, rng) -> Market
#   Market: U, V, user_segment, adv_segment, value, lift

generate_arrivals(cfg, rng) -> (day int16[N], timestamp int32[N], user_id int32[N])

assign(cfg, arrivals, market, rng) -> Assignment
#   auction_arm int8[N], adv_arm int8[A] (chỉ cluster), wallet int8[N] (chỉ budget_split)

MetricsWriter(path).add(columns: dict[str, ndarray]); .close()

# CM
run_auction(bids, reserve) -> (winner_idx, price)
Pacer.update(spend, elapsed_fraction) -> multiplier
# DS (model CTR), simulator gọi
predict_ctr(market, user_ids, adv_ids, arm) -> pred_ctr
#   arm: 0/1 theo auction, hoặc theo advertiser (cluster). Pre-period truyền 0
simulate(cfg, market, arrivals, assignment, budgets, rng, writer) -> None
calibrate_budgets(cfg, market, arrivals, rng) -> budget float64[A]
```

## 6. Kiểm thử

- `test_deterministic_replay`: cùng seed hai lần, so **nội dung** bảng (không hash byte file).
- `test_auction_math`: giá thanh toán, reserve, hòa.
- `test_budget_conservation`: không ví nào tiêu quá ngân sách, kể cả 2 ví của budget-split.
- `test_pacing_converges`: multiplier gần với first-price pacing equilibrium giải offline (như `scripts/toy_check.py`).
- `test_srm`: tỉ lệ chia theo đúng đơn vị randomize (user, segment, khung giờ), không đếm trên auction.
- `test_aa`: lift bằng 0 thì mọi estimator cho kết quả quanh 0, CI coverage gần 95%.

## 7. Hiệu năng

Batch đầy đủ khoảng 1.200 lần chạy (8 chế độ, 3 mức ngân sách, 50 seed), mỗi lần 2,1 triệu auction. Một vòng lặp auction tối giản (100 advertiser, chọn người thắng bằng numpy) đo được khoảng 2 micro giây mỗi auction, tức vài giây cho một lần chạy. Đây chỉ là cận dưới, vì simulator thật còn có ví, segment, ghi bảng và hai arm. Tuần 2 đo lại trên simulator thật rồi mới quyết định có cần Numba hay giảm kích thước.
