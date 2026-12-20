# Roadmap

Dự án làm gì và vì sao: [project-plan.md](project-plan.md). Thiết kế kỹ thuật: [system-architecture.md](system-architecture.md).

**DS** = causal inference, hướng Data Science. **CM** = CS + Math, hướng SWE.

## 0. Mục tiêu và sản phẩm cuối

**Câu hỏi:** khi các advertiser dùng chung ngân sách, kiểu A/B test nào còn cho quyết định ship đúng, và ở mức ngân sách nào thì kiểu nào bắt đầu sai?

**Sản phẩm cuối** (chưa cái nào được xây, hiện chỉ có `scripts/toy_check.py`):

| # | Sản phẩm | Ai | Vai trò |
| :--- | :--- | :--- | :--- |
| 1 | Simulator chạy bằng một lệnh (`make reproduce`), ai clone cũng ra cùng số | CM | Bằng chứng code chạy được |
| 2 | **Bảng kết quả chính:** 4 kiểu test x 3 mức ngân sách, 50 seed, gồm bias, RMSE, độ phủ CI và tỉ lệ quyết định ship sai | DS | Câu trả lời của dự án |
| 3 | Report kỹ thuật trong `report/`, có error bars và mục giới hạn | DS | Thứ để đọc và phỏng vấn |
| 4 | Web demo một trang trong `web/` | DS | Xem trong 60 giây |
| 5 | Experiment service: API, hàng đợi, worker, Docker | CM | Phần backend để kể |

**Câu trả lời cuối** có dạng: "ở ngân sách vừa, Naive A/B bảo ship một model làm giảm doanh thu trong X% số lần, Budget-Split sai Y%". X và Y chưa biết. Kết quả nhạt mà đo đúng và giải thích được vẫn là kết quả tốt, nên không hứa trước con số lớn.

**Xong khi đủ 5 điều:**

1. Simulator tái lập được hiện tượng: Naive lệch xa ground truth khi ngân sách thiếu, và không lệch khi ngân sách dư.
2. Test A/A (hai nhóm giống hệt) cho kết quả quanh 0, độ phủ CI gần 95%. Thấp hơn một chút vẫn chấp nhận được và phải ghi vào report, như paper Liao.
3. Có bảng quyết định sai cho đủ 4 kiểu và 3 mức ngân sách.
4. Máy sạch chạy `make reproduce` ra đúng số trong report.
5. Mỗi người giải thích được phần của người kia trong 5 phút.

Ba mốc ở mục 6 là cổng kiểm tra. Mốc 2 quan trọng nhất.

## 1. Bắt đầu

**Chưa biết bắt đầu từ đâu thì làm đúng 5 bước này.** Mỗi người có một file hướng dẫn bằng tiếng Anh, ghi rõ đoạn nào của paper cần đọc, giải thích ngắn, và task đầu tiên.

| Ai | File | Task đầu tiên |
| :--- | :--- | :--- |
| DS | [reference/reading-guide-ds.md](../reference/reading-guide-ds.md) | D1, branch `feat/d1-market` |
| CM | [reference/reading-guide-cs-math.md](../reference/reading-guide-cs-math.md) | C1, branch `feat/c1-auction` |

1. Clone repo và cài đặt (lệnh bên dưới).
2. Chạy `scripts/toy_check.py` ở một cửa sổ khác, vừa chạy vừa đọc.
3. Mở file hướng dẫn của mình, làm phần "Start here".
4. Đọc glossary khi gặp từ lạ.
5. Mở pull request nhỏ đầu tiên trong vài ngày đầu để người kia xem sớm.

```powershell
git clone https://github.com/aansensei/ad-auction-interference-sim.git
```

```powershell
python -m pip install -r requirements.txt
```

```powershell
python -m pytest -q
```

```powershell
python scripts/toy_check.py
```

## 2. Có nên đọc reference không

Có, nhưng không đọc hết. Đọc [glossary.md](glossary.md) trước, rồi [references.md](references.md) để biết mỗi paper nói gì. Đoạn cần đọc theo từng role, kèm trang và giải thích, nằm trong hai file hướng dẫn ở mục 1.

| Tài liệu | Ai | Đọc gì | Khi nào |
| :--- | :--- | :--- | :--- |
| Liu et al. (Budget-Split) | **Cả hai, bắt buộc** | Abstract, phần 1, phần 2.3 (switchback), phần 3 (budget-split) | Ngày 1 |
| Liao et al. (Pacing equilibrium) | **Cả hai** abstract và phần 1. CM đọc thêm phần mô hình pacing | Chứng minh chỉ cần khi làm stretch debiasing | Ngày 2, phần mô hình ở tuần 2 |
| Bojinov et al. (Switchback) | DS | Phần thiết kế và estimator | Trước D8 |
| Deng et al. (CUPED) | DS | Toàn bài, ngắn | Trước D10 |

Không đọc reference vẫn code được tuần 1, nhưng sẽ không trả lời được vì sao Budget-Split đúng.

## 3. Backend, frontend, deploy

| Phần | Ở đâu | Công nghệ | Ai |
| :--- | :--- | :--- | :--- |
| Simulator | `engine/`, `algorithms/` | Python | CM (market, traffic, router, writer: DS) |
| Analytics | `analytics/` | Python, DuckDB | DS |
| **Experiment service (backend)** | `service/` | FastAPI, Postgres, worker | CM |
| Web demo (frontend) | `web/` | HTML và JavaScript tĩnh | DS |

**Experiment service** là nền tảng chạy thí nghiệm thu nhỏ: gửi config, job vào hàng đợi, worker chạy simulator, trả trạng thái và kết quả. Chỉ bắt đầu **sau Mốc 2**. Trước đó simulator phải gọi được qua một hàm `run_experiment(cfg)` để bọc API vào dễ. Thiết kế: [system-architecture.md](system-architecture.md).

**Web demo** đọc `web/data/results.json` tính sẵn, nên vẫn chạy được khi service tắt.

**Deploy**
- Web demo: **GitHub Pages**, miễn phí. Workflow `.github/workflows/pages.yml` chạy khi `web/` thay đổi trên `main`. Bật một lần: repo Settings, Pages, Source chọn "GitHub Actions".
- Service: cần chỗ chạy container và Postgres. Chọn nhà cung cấp ở task C15 và xem giá lúc đó. `docker compose up` chạy được ở máy là bắt buộc, deploy công khai là phần cộng thêm.

## 4. CI/CD

- **CI** (`ci.yml`): mỗi push và pull request vào `main` chạy `ruff check` và `pytest`.
- **CD** (`pages.yml`): deploy `web/`. Chưa chạy cho đến khi có trang ở task D12.
- Chỉ merge khi CI xanh.

## 5. Branch

**Làm tới đâu tạo branch tới đó.** Hiện có 2 branch đầu tiên: `feat/d1-market` (DS) và `feat/c1-auction` (CM). Tên các branch sau lấy theo cột Branch ở mục 6.

Bắt đầu một branch đã có:

```powershell
git fetch origin
```

```powershell
git switch feat/d1-market
```

```powershell
git merge origin/main
```

Tạo branch cho task mới:

```powershell
git switch -c feat/d2-traffic origin/main
```

```powershell
git push -u origin feat/d2-traffic
```

Xong thì mở pull request vào `main`, người kia review, merge, xóa branch.

## 6. Task

### Ngày 1 và 2 (làm chung, không cần branch)

- [ ] **S1** Đọc glossary, project plan, architecture doc và phần bắt buộc ở mục 2.
- [ ] **S2** Chạy `scripts/toy_check.py`, giải thích được cho nhau vì sao ra bảng trong README.
- [ ] **S3** Chốt chữ ký hàm và schema trong architecture doc. Chốt luôn: ở chế độ `synthetic_lift`, `pred_ctr` bằng `true_ctr` đã nhân `(1 + lift)` cho advertiser ở treatment. Khi có model CTR thì `true_ctr` không đổi và `pred_ctr` lấy từ model.
- [ ] **S4** Thêm `pyarrow`, `duckdb` vào `requirements.txt`.
- [ ] **S5** Bật bảo vệ branch `main` (cần pull request và CI xanh): repo Settings, Branches.

### Tuần 1: chạy được từ đầu đến cuối

| ID | Ai | Branch | Task | Xong khi |
| :--- | :--- | :--- | :--- | :--- |
| D1 | DS | `feat/d1-market` | `algorithms/market.py`: low-rank CTR, segment, value, lift | Cùng seed ra cùng market, lift trung bình gần +5% |
| D2 | DS | `feat/d2-traffic` | `engine/traffic.py`: Poisson không đồng nhất | Số arrival mỗi giờ khớp đường cường độ |
| D3 | DS | `feat/d3-router-basic` | Router: global control, global treatment, naive | Test tỉ lệ chia theo user |
| D4 | DS | `feat/d4-writer` | `engine/writer.py`, `scripts/mock_data.py` | Ghi đúng schema metrics |
| C1 | CM | `feat/c1-auction` | `algorithms/auction.py`: first-price, reserve | Unit test các trường hợp biên |
| C2 | CM | `feat/c2-simulator` | `engine/simulator.py`, chưa giới hạn ngân sách | Chạy 1 ngày 100k auction, gọi được qua `run_experiment(cfg)`, giá thầu dùng `pred_ctr`, click dùng `true_ctr` |
| C3 | CM | `feat/c3-replay` | Test deterministic replay | Cùng seed ra cùng nội dung bảng |

**Mốc 1:** một lệnh chạy global control và global treatment, ra revenue lift. Làm **bản mỏng chạy hết đường trước** (market, auction, pacing đơn giản, ghi bảng, một estimator), chưa cần đẹp. Số từ `toy_check.py` là thị trường giả random theo auction, nên chỉ simulator thật mới xác nhận được.

### Tuần 2: tái hiện bias

| ID | Ai | Branch | Task | Xong khi |
| :--- | :--- | :--- | :--- | :--- |
| C4 | CM | `feat/c4-pacing-pid` | Ví ngân sách, PID pacing | Không ví nào vượt ngân sách, mu gần equilibrium offline |
| C5 | CM | `feat/c5-calibration` | Calibration ngân sách 3 mức | Tỉ lệ cạn ví ở 3 mức khác rõ |
| C6 | CM | `feat/c6-split-wallets` | Hai ví cho budget-split | Test bảo toàn ngân sách từng ví |
| D5 | DS | `feat/d5-router-designs` | Router budget-split, switchback, cluster | Test cho từng thiết kế |
| D6 | DS | `feat/d6-ground-truth` | DuckDB, ground truth, SRM theo đơn vị randomize | A/A không báo động giả |
| D7 | DS | `feat/d7-estimators-basic` | Estimators Naive và Budget-Split | So được với ground truth |

**Mốc 2:** tái lập bảng trong README bằng simulator thật, 10 seed. **Chưa đạt thì không làm việc mới.**

### Tuần 3: đủ 4 thiết kế và thống kê

| ID | Ai | Branch | Task | Xong khi |
| :--- | :--- | :--- | :--- | :--- |
| D8 | DS | `feat/d8-switchback-cluster` | Estimators Switchback (1h, 4h, 12h) và Cluster | Chạy đủ 6 chế độ |
| D9 | DS | `feat/d9-inference` | Cluster-robust SE, block bootstrap, CI coverage | Coverage A/A gần 95% |
| D13 | DS | `feat/d13-ctr-models` | Model CTR: trung bình theo advertiser (control) và logistic matrix factorization (treatment) | Treatment có log loss thấp hơn trên dữ liệu giữ lại, có biểu đồ calibration |
| D14 | DS | `feat/d14-model-treatment` | Dùng model làm treatment, chạy lại đủ thiết kế | Bảng offline metric, lift thật, lift từng thiết kế đo, quyết định đúng hay sai |
| C7 | CM | `feat/c7-runner` | Runner đa tiến trình, 50 seed | Full batch bằng một lệnh |
| C9 | CM | `feat/c9-speed` | Numba nếu batch quá chậm | Đo trước và sau |
| C12 | CM | `feat/c12-service-api` | FastAPI: `POST /runs`, `GET /runs/{id}`, `GET /runs/{id}/results` | Config sai bị từ chối với lỗi rõ ràng |
| C13 | CM | `feat/c13-worker` | Job queue trong Postgres (`FOR UPDATE SKIP LOCKED`), worker, trạng thái, retry | Hai worker không nhận trùng job; worker chết giữa chừng thì job chạy lại |

**Mốc 3:** bảng tỉ lệ quyết định sai cho mọi thiết kế và mức ngân sách, kèm Monte Carlo standard error.

### Tuần 4: công bố

| ID | Ai | Branch | Task | Xong khi |
| :--- | :--- | :--- | :--- | :--- |
| D11 | DS | `feat/d11-report` | Technical report trong `report/` | Biểu đồ có error bars, có mục giới hạn và mục lý thuyết pacing |
| D12 | DS | `feat/d12-web` | Web demo trong `web/` | Deploy được, xem được trên điện thoại, số khớp report |
| C10 | CM | `feat/c10-reproduce` | `make reproduce`, Dockerfile, benchmark | Máy sạch chạy ra đúng số |
| C14 | CM | `feat/c14-cache-limits` | Cache theo hash của config, giới hạn kích thước run, API key cho `POST` | Gửi trùng config không chạy lại; request quá lớn bị từ chối |
| C15 | CM | `feat/c15-service-deploy` | Docker Compose (api, worker, postgres), CI build image, deploy | Máy sạch `docker compose up` là chạy |

**Stretch:** CUPED (D10, branch `feat/d10-cuped`), Dual Mirror Descent (C8), GSP, debiasing theo Liao et al., chia ngân sách nhiều arm hơn để tìm chỗ budget-split hỏng.

## 7. Trễ thì cắt theo thứ tự

1. Stretch.
2. Switchback 1h và 12h, giữ 4h.
3. Web demo (D12).
4. Deploy công khai của service (giữ chạy được bằng Docker Compose).
5. Cache và giới hạn (C14).
6. Model CTR (D13, D14), quay về `synthetic_lift`.

Không cắt: ground truth, Naive, Budget-Split, Cluster, Switchback 4h, 3 mức ngân sách, 50 seed, error bars.
