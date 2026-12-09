# Project Plan (2 người, 4 tuần)

Hai thành viên:

- **DS:** causal inference và experiment design, cùng các module dữ liệu (market, traffic, router, writer).
- **CM (CS + Math):** auction, pacing và simulator.

SVD chia sẻ được vì cả 2 cùng học ECE 532, nên Market Generator giao cho DS để CM không bị quá tải.

## 1. Câu hỏi nghiên cứu

Khi Treatment làm tăng CTR thật thêm 5%, bias và variance của 4 thiết kế (**Naive User-Level**, **Advertiser Cluster**, **Switchback**, **Budget-Split**) thay đổi thế nào khi thị trường chuyển từ **dư ngân sách** sang **thiếu ngân sách**?

- Ground truth: chạy 100% Global Treatment và 100% Global Control trong cùng một thị trường.
- Metric chính: `clicks per auction` ở cấp nền tảng. Estimand là $\tau_{\text{true}} = E[\text{clicks} \mid \text{global T}] - E[\text{clicks} \mid \text{global C}]$.
- Treatment: `true_ctr` nhân với $(1 + 0.05)$, bị chặn trên bằng 1.

Paper nền: Liu, Mao, Kang (KDD 2021, Budget-Split) và Liao et al. (2024, First-Price Pacing). Xem [reference/README.md](../reference/README.md).

## 2. Phạm vi

Làm:

- Market SVD, traffic Poisson không đồng nhất, 4 thiết kế thí nghiệm cộng global control và global treatment.
- FPA và GSP kèm reserve price, pacing bằng PID và Dual Mirror Descent.
- 4 estimators, SRM check, cluster-robust SE, block bootstrap, CUPED.
- Monte Carlo 50 seeds cho 3 mức ngân sách, Parquet, Docker, `make reproduce`.

Không làm: mô hình pCTR ML (ONNX, LightGBM, cache), calibration, gRPC, web dashboard. Bid shading UCB là tùy chọn, xem mục 6.

## 3. Phân chia theo file

| File | Nội dung | Chủ sở hữu |
| :--- | :--- | :--- |
| `algorithms/market.py` | Market SVD: `R = U V^T + eps`, cụm cạnh tranh, value và budget từng advertiser | DS |
| `engine/traffic.py` | Arrivals theo Poisson không đồng nhất | DS |
| `engine/router.py` | `treatment_arm` cho 6 chế độ thí nghiệm | DS |
| `engine/writer.py` | Ghi Parquet theo batch, đúng schema 11 cột | DS |
| `analytics/` | Đọc log, ground truth, SRM, 4 estimators, bootstrap, CUPED, biểu đồ | DS |
| `scripts/mock_data.py` | Sinh Parquet giả để DS làm việc từ ngày 1 | DS |
| `report/` | Technical report | DS |
| `engine/simulator.py` | Vòng lặp đấu giá, ví ngân sách, click, cập nhật trạng thái, deterministic replay | CM |
| `algorithms/auction.py` | FPA, GSP, reserve price | CM |
| `algorithms/pacing.py` | PID, Dual Mirror Descent | CM |
| `algorithms/shading.py` | UCB bid shading (tùy chọn) | CM |
| `engine/runner.py` | CLI chạy nhiều seeds bằng `multiprocessing` | CM |
| `Dockerfile`, `Makefile`, `.github/workflows/` | Môi trường, `make reproduce`, CI | CM |
| `docs/theory.md` | Cơ sở toán của pacing, vì sao DMD hội tụ | CM |

Tests: mỗi người viết test cho phần của mình (`test_auction_math`, `test_deterministic_replay` thuộc CM; `test_srm`, `test_router`, `test_market` thuộc DS). Benchmark throughput và RAM: CM.

Khối lượng ước tính: mỗi bên có 1 việc lớn (CM: simulator; DS: estimators và report), vài việc vừa, vài việc nhỏ. Bên DS nhẹ hơn ở tuần 1 và 2, nặng hơn ở tuần 3 và 4. Bên CM ngược lại.

## 4. Interface giữa 2 người

Chốt trong **2 ngày đầu**. Đổi thì phải báo nhau. Mọi hàm nhận `rng` (NumPy `Generator`) tách ra từ `master_seed`, không tự tạo RNG.

```python
# DS
generate_market(cfg, rng) -> Market
#   Market: U (n_users,k), V (n_adv,k), user_cluster (n_users,) int16,
#           value (n_adv,), budget (n_adv,), base_ctr(u, a) tính từ U, V

generate_arrivals(cfg, rng) -> (timestamps int64[N], user_ids int32[N])   # sắp theo thời gian

assign_arm(cfg, timestamps, user_ids, user_cluster) -> arm int8[N]

# CM
Auction.clear(bids, reserve, mechanism) -> (winner_idx, winning_bid, clearing_price)
Pacer.update(state, spend, t) -> multiplier

# DS viết, CM gọi
ParquetWriter(out_dir, batch_size).append(columns: dict[str, ndarray]); .close()
```

Quy ước thêm:

- `budget_split`: `arm` cũng là chỉ số ví. Simulator của CM cấp 2 ví cho mỗi advertiser, mỗi ví $0.5 B_i$. DS không cần biết chi tiết ví.
- `cluster`: randomize theo `user_cluster`. `switchback`: theo $\lfloor t / T \rfloor$ với $T \in \{1\text{h}, 4\text{h}, 12\text{h}\}$.
- Ba mức ngân sách: `budget_i = ratio * chi_tieu_khong_gioi_han_i`. Giá trị khởi điểm: loose 2.0, medium 1.0, tight 0.4. Hai người cùng chỉnh ở tuần 3 sao cho bias của Naive thực sự khác nhau giữa 3 mức.
- Schema Parquet và `config.yaml`: theo [system-architecture.md](system-architecture.md).

## 5. Lộ trình

| Tuần | DS | CM | Mốc cuối tuần |
| :--- | :--- | :--- | :--- |
| **1** | Chốt contracts, `mock_data.py`, pipeline DuckDB đọc log, SRM, Naive ATE trên mock. Viết `market.py`, `traffic.py`, `writer.py`, router cho naive, global control, global treatment | `auction.py` (FPA, GSP, reserve) kèm test. `simulator.py` chạy không giới hạn ngân sách, đủ cột log, có test deterministic replay | **Sync 1:** 100k auctions thật chạy qua pipeline của DS, ra Naive ATE |
| **2** | Router cho cluster, switchback, budget_split. Script ground truth. Estimators Naive, Cluster, Switchback. Cluster-robust SE | Ví ngân sách (kể cả 2 ví cho budget_split), PID. Tối ưu Numba tới 1M auctions trong vài giây. Bắt đầu Dual Mirror Descent | **Sync 2:** biểu đồ bias của Naive theo 3 mức ngân sách (khoảng 10 seeds) |
| **3** | Estimator Budget-Split, block bootstrap, CUPED, CI coverage. Chạy full 50 seeds | Hoàn thiện Dual Mirror Descent, `runner.py` đa tiến trình, Dockerfile. Chỉnh ngân sách cùng DS | **Sync 3:** chạy full 50 seeds cho 3 kịch bản, 6 thiết kế |
| **4** | Report, biểu đồ bias-variance và CI coverage (có error bars) | Benchmark throughput và RAM, `docs/theory.md`, Makefile `make reproduce`, CI. UCB shading nếu còn thời gian | **Final:** repo sạch, `make reproduce` tái lập đúng các bảng trong report |

## 6. Rủi ro và thứ tự cắt

- Điểm nghẽn là simulator của CM ở tuần 1 và 2. DS có mock data nên không bị chặn, nhưng nếu đến cuối tuần 2 chưa có dữ liệu thật thì DS hỗ trợ CM viết test và debug.
- Nếu trượt tiến độ, cắt theo thứ tự: UCB shading, Dual Mirror Descent (giữ PID), GSP (giữ FPA), `switchback` với $T=12\text{h}$.
- Không cắt: ground truth, Budget-Split, 3 mức ngân sách, 50 seeds, error bars.
- Mọi biểu đồ có error bars. Không kết luận từ 1 seed.
