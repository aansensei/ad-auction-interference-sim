# Roadmap

Dự án làm gì và vì sao: [project-plan.md](project-plan.md). Thiết kế kỹ thuật: [system-architecture.md](system-architecture.md). Sổ số liệu: [results.md](results.md).

**DS** = causal inference, hướng Data Science. **CM** = CS + Math, hướng SWE.

## 0. Mục tiêu và sản phẩm cuối

**Câu hỏi:** khi các advertiser dùng chung ngân sách, kiểu A/B test nào còn cho quyết định ship đúng, và ở mức ngân sách nào thì kiểu nào bắt đầu sai?

**Sản phẩm cuối** (hiện có `scripts/toy_check.py` và bản đầu của web app trong `frontend/`):

| # | Sản phẩm | Ai | Vai trò |
| :--- | :--- | :--- | :--- |
| 1 | Simulator chạy bằng một lệnh (`make reproduce`), ai clone cũng ra cùng số | CM | Bằng chứng code chạy được |
| 2 | **Bảng kết quả chính:** 4 kiểu test x 3 mức ngân sách, 50 seed, gồm bias, RMSE, độ phủ CI và tỉ lệ quyết định ship sai | DS | Câu trả lời của dự án |
| 3 | Report kỹ thuật trong `report/`, có error bars và mục giới hạn | DS | Thứ để đọc và phỏng vấn |
| 4 | **Web app** trong `frontend/`: Play, Check, Plan, Research (mục 0.1) | DS | Người ngoài vào xài được, không cần cài gì |
| 5 | Experiment service: API, hàng đợi, worker, Docker | CM | Chạy những thí nghiệm lớn mà trình duyệt chạy không nổi |
| 6 | **Benchmark:** chấm điểm estimator của người khác bằng một lệnh | DS | Researcher dùng lại được |

**Câu trả lời cuối** có dạng: "ở ngân sách vừa, Naive A/B bảo ship một model làm giảm doanh thu trong X% số lần, Budget-Split sai Y%". X và Y chưa biết. Kết quả nhạt mà đo đúng và giải thích được vẫn là kết quả tốt, nên không hứa trước con số lớn.

**Xong khi đủ 7 điều:**

1. Simulator tái lập được hiện tượng: Naive lệch xa ground truth khi ngân sách thiếu, và không lệch khi ngân sách dư.
2. Test A/A (hai nhóm giống hệt) cho kết quả quanh 0, độ phủ CI gần 95%. Thấp hơn một chút vẫn chấp nhận được và phải ghi vào report, như paper Liao.
3. Có bảng quyết định sai cho đủ 4 kiểu và 3 mức ngân sách.
4. Máy sạch chạy `make reproduce` ra đúng số trong report.
5. Mỗi người giải thích được phần của người kia trong 5 phút.
6. Mọi con số trong README, report, web và resume đều có mã trong [results.md](results.md).
7. README, report và web dẫn nguồn đủ theo [quy tắc dẫn nguồn](references.md#7-quy-tắc-dẫn-nguồn).

Ba mốc ở mục 6 là cổng kiểm tra. Mốc 2 quan trọng nhất.

### 0.1 Ai xài, xài để làm gì

| Phần | Ai xài | Họ làm gì | Vì sao họ cần | Tình trạng |
| :--- | :--- | :--- | :--- | :--- |
| **Play: "Ship or not?"** | Recruiter, sinh viên ôn phỏng vấn A/B testing | Xem kết quả một A/B test, bấm Ship hoặc Không, rồi lật ra sự thật. Cuối game có điểm | Hiểu trong 2 phút, tự bị lừa một lần nên nhớ | Xong, dùng số 50 sàn (R-011) |
| **Check: "Can I trust this test?"** | Người chạy ads, marketer, PM | Nhập doanh thu hai nhóm trước và trong lúc test | Biết phần chênh lệch là tiền mới hay tiền lấy của nhóm kia | Xong, không cần simulator |
| **Today** | Người chạy ads cho shop, freelancer có vài khách nhỏ | Mỗi sáng nhập số đã tiêu, xem hôm nay nên tiêu bao nhiêu | Khỏi cạn tiền giữa tháng, có lý do quay lại mỗi ngày | Xong, không cần simulator |
| **Plan** | Data scientist, PM ở marketplace | Chọn mức ngân sách, độ cạnh tranh chéo và số ngày, xem từng kiểu test quyết định sai bao nhiêu phần trăm | Chọn kiểu test trước khi chạy thật | Xong bản đầu: số chính 50 sàn, số ngày 10 sàn (R-014), bản đồ thử sớm (R-006) |
| **Research và Benchmark** | Researcher | Trang Research giải thích cách đo và hiện bảng điểm. Benchmark: viết một hàm estimator, chạy một lệnh, nhận bias, RMSE, độ phủ CI, tỉ lệ quyết định sai | Có đáp án đúng để chấm, dữ liệu thật không có | Trang và lệnh benchmark xong, bảng điểm trên simulator đầy đủ chưa chạy |

**Check tính gì.** Trước test hai nhóm thu 50 và 50, trong lúc test thu 55 và 45. A/B test báo hơn 22%, nhưng tổng vẫn 100, nên phần hơn là lấy của nhóm kia. Đây là dấu hiệu cảnh báo, không phải kết luận: doanh thu còn đổi theo mùa, nên trang phải nói rõ và có ô nhập xu hướng chung. Số người dùng nhập chỉ nằm trong trình duyệt của họ, không gửi đi đâu.

**Plan lấy số từ đâu.** Đọc `frontend/public/data/plan.json`, do `analytics/plan.py` xuất ra. Mỗi dòng là một tổ hợp ngân sách, `leak`, số ngày và kiểu test. Mới có 10 seed nên trang hiện số sàn sai trên 10 và ghi rõ là mẫu nhỏ, không hiện phần trăm.

**Lab (stretch)** cho người dùng tự chạy thí nghiệm nhỏ ngay trên web, bằng chính code Python của repo qua Pyodide, không viết lại simulator bằng JavaScript.

**Benchmark nhận gì.** Một hàm `estimate(metrics, design) -> (lift, ci_low, ci_high)`. Estimators của mình trong `analytics/` dùng đúng chữ ký này, nên bảng kết quả chính và benchmark là cùng một đoạn code.

**CM lưu ý từ C1, C2** để Plan có số và sau này làm được Lab:

- `algorithms/` và `engine/` chỉ import numpy, trừ `engine/writer.py` và `engine/runner.py`. Numba là tùy chọn, không có vẫn chạy.
- `run_experiment(cfg)` trả kết quả trong bộ nhớ, việc ghi file nằm bên ngoài.
- Chạy được với config nhỏ (ví dụ 5.000 auction, 50 advertiser).
- Batch cho Plan cần 3 mức `leak` (`low` 0,01, `medium` 0,03, `high` 0,1) và chạy 28 ngày thí nghiệm. Kết quả 7 và 14 ngày cắt ra từ cùng lần chạy đó.
- Lưu batch cho Plan ở `{root}/leak={low,medium,high}/design=.../budget=.../seed=.../metrics.parquet`, budget là `2.0`, `1.0`, `0.4`. `python -m analytics.plan` đọc đúng cấu trúc này.
- Trình duyệt dùng số nguyên 32 bit, nên mảng dùng để đếm hoặc đánh chỉ số thì ép về `np.intp`.

**Biết là xài được khi** đưa cho người ngoài mà không hướng dẫn: một người chơi xong Play dưới 2 phút và nói lại được vì sao bị lừa, một người dùng Plan chọn được kiểu test cho tình huống của họ, một người chấm được estimator của mình trong 15 phút theo README.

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
| Web app (frontend) | `frontend/` | React, TypeScript, Vite | DS |

**Experiment service** là nền tảng chạy thí nghiệm thu nhỏ: gửi config, job vào hàng đợi, worker chạy simulator, trả trạng thái và kết quả. Chỉ bắt đầu **sau Mốc 2**. Trước đó simulator phải gọi được qua một hàm `run_experiment(cfg)` để bọc API vào dễ. Thiết kế: [system-architecture.md](system-architecture.md).

**Web app** không cần service: Play đọc `frontend/public/data/results.json` tính sẵn, Check tính tại chỗ, Plan và Research đọc JSON do `analytics/` xuất. Mẫu từng file nằm trong `frontend/README.md`. Service dành cho thí nghiệm lớn (nhiều seed, nhiều auction).

**Deploy**
- Web app: **Cloudflare** (Workers static assets), gói miễn phí, file tĩnh không tính lượt tải. DS làm chủ project, thư mục build là `frontend`. Chưa nối, làm ở task D12 sau khi có số 50 seed. Cấu hình đã có trong `frontend/wrangler.jsonc`, các ô cần điền trên Cloudflare nằm ở [frontend/README.md](../frontend/README.md).
- Service: cần chỗ chạy container và Postgres. Chọn nhà cung cấp ở task C15 và xem giá lúc đó. `docker compose up` chạy được ở máy là bắt buộc, deploy công khai là phần cộng thêm.

## 4. CI/CD

- **CI** (`ci.yml`): mỗi push và pull request vào `main` chạy `ruff check` và `pytest`. Với `frontend/` thì chạy thêm typecheck, test và build.
- **CD:** Cloudflare tự deploy `frontend/` khi `main` thay đổi, sau khi nối project.
- Chỉ merge khi CI xanh.

## 5. Branch

**Làm tới đâu tạo branch tới đó.** Các branch đã merge thì không làm tiếp trên đó. Tên các branch sau lấy theo cột Branch ở mục 6.

Bắt đầu một branch đã có:

```powershell
git fetch origin
```

```powershell
git switch feat/c12-service-api
```

```powershell
git merge origin/main
```

Tạo branch cho task mới:

```powershell
git switch -c feat/c12-service-api origin/main
```

```powershell
git push -u origin feat/c12-service-api
```

Xong thì mở pull request vào `main`, người kia review, merge, xóa branch.

## 6. Task

**Tiến độ (28/12/2026)**

| Trạng thái | Task |
| :--- | :--- |
| Xong, nằm trên `main` | C1 đến C8 (đã có ví, hai cách pacing và runner), D1 đến D9, D11 (có bảng chính), D12 (bản đầu, chưa deploy), D14 (3 seed, R-004), D15 (10 seed, R-014), D16 (R-018), D10 (R-017), D18 (thử sớm 10 seed, R-009), D19 (thử sớm 10 seed, R-010), D20, D21 (R-015, R-016) |
| Đạt | **Mốc 2** và phần số của **Mốc 3**: bảng chính 50 seed với ví khít (R-011) và ví lệch (R-016). Test A/A sát 0, giữ 0 từ 93,4% đến 100% (R-015) |
| Trên `main`, mới chạy trên dữ liệu giả | D13 |
| Tiếp theo | CM: C12, C13. DS: D17, rồi deploy (D12) |

### Số chính thức: chạy những gì

**Vì sao phải chạy hai kiểu ví.** Ví mặc định đúng bằng mức advertiser đã tiêu dưới bản cũ. Ở ngân sách vừa, bản mới lời hay lỗ tùy vào chính giả định này: ví khít thì lift thật -1,9%, ví lệch thì +1,6% (R-011 và R-016 trong [results.md](results.md)). Chỉ chạy một kiểu thì kết luận không đứng vững.

**Phải chạy gì**

| Batch | `auction.budget_noise` | Lưu ở |
| :--- | :--- | :--- |
| Ví khít, đã đủ 50 seed | 0 | `data/official/design=.../budget=.../seed=.../metrics.parquet` |
| Ví lệch, đã đủ 50 seed | 0,5 | `data/official_noise_0.5/design=.../budget=.../seed=.../metrics.parquet` |

- Mỗi batch: ngân sách `2.0`, `1.0`, `0.4` và 8 thư mục `global_control`, `global_treatment`, `naive_user`, `budget_split`, `cluster`, `switchback_1h`, `switchback_4h`, `switchback_12h`. 50 seed là 1.200 run.
- **Không ghi chung một thư mục.** Đường dẫn không có chỗ cho `budget_noise`, nên batch sau sẽ đè batch trước.
- Cùng seed thì mọi thiết kế có cùng market, lượt khách và ví. Runner chỉ đổi config rồi gọi `run_experiment(cfg)`, không tự tạo số ngẫu nhiên.
- Thứ tự: 10 seed cho cả hai batch trước (Mốc 2), xem số ổn rồi mới chạy đủ 50 seed (Mốc 3).
- Đo ngày 24/12 trên máy DS, cỡ mặc định: khoảng 17 giây khi chạy một mình, trung bình 30 giây mỗi run khi chạy 5 tiến trình. 1.200 run mất khoảng 2 tiếng và 11 GB.
- Đừng dùng `--force` để chạy lại rồi tắt giữa chừng: `run.json` cũ còn đó nên file hỏng bị coi là xong. Xóa thư mục run đó rồi chạy lại.
- Chạy xong thì `python -m analytics.report` cho từng thư mục, rồi ghi số vào `results.md`.
- Batch cho trang Plan (3 mức `leak`, 28 ngày, mục 0) là batch khác, đã chạy 10 seed (R-014).

**Đã đổi trong `engine/simulator.py`, nhờ Toan xem lại:** `budget_noise` và `budget_mix` trong `calibrate_budgets`, và tham số `models`, `fit_models` để dùng model CTR làm bản mới (D14). Không đặt gì thì mọi thứ chạy như cũ.

**Chưa giải thích được, thấy gì lạ thì ghi lại:** ở ngân sách vừa, Budget-Split lệch khoảng +0,5 điểm vì bên cũ hụt tiền nhiều hơn bên mới.

### Ngày 1 và 2 (làm chung, không cần branch)

- [ ] **S1** Đọc glossary, project plan, architecture doc và phần bắt buộc ở mục 2.
- [ ] **S2** Chạy `scripts/toy_check.py`, giải thích được cho nhau vì sao ra bảng trong README.
- [ ] **S3** Chốt chữ ký hàm và schema trong architecture doc. Chốt luôn: ở chế độ `synthetic_lift`, `pred_ctr` bằng `true_ctr` đã nhân `(1 + lift)` cho advertiser ở treatment. Khi có model CTR thì `true_ctr` không đổi và `pred_ctr` lấy từ model.
- [x] **S4** Thêm `pyarrow`, `duckdb` vào `requirements.txt`.
- [ ] **S5** Bật bảo vệ branch `main` (cần pull request và CI xanh): repo Settings, Branches.
- [x] **S6** License của repo là MIT, đứng tên cả hai: [LICENSE](../LICENSE).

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

**Mốc 2:** tái lập bảng trong README bằng simulator thật, 10 seed. **Chưa đạt thì không làm việc mới**, trừ web app (D12) vì không phụ thuộc simulator.

### Tuần 3: đủ 4 thiết kế và thống kê

| ID | Ai | Branch | Task | Xong khi |
| :--- | :--- | :--- | :--- | :--- |
| D8 | DS | `feat/d8-switchback-cluster` | Estimators Switchback (1h, 4h, 12h) và Cluster | Chạy đủ 6 chế độ |
| D9 | DS | `feat/d9-inference` | Cluster-robust SE, block bootstrap, CI coverage | Coverage A/A gần 95% |
| D13 | DS | `feat/d13-ctr-models` | Model CTR: trung bình theo advertiser (control) và logistic matrix factorization (treatment). Market 2.000 user, 4 chiều | Treatment có log loss thấp hơn trên dữ liệu giữ lại, có biểu đồ calibration |
| D14 | DS | `feat/d14-model-treatment` | Dùng model làm treatment, chạy lại đủ thiết kế | Bảng offline metric, lift thật, lift từng thiết kế đo, quyết định đúng hay sai |
| C7 | CM | `feat/c7-runner` | Runner đa tiến trình, 50 seed | Full batch bằng một lệnh. Mỗi run lưu kèm commit, config, seed và thời gian chạy. Đo thời gian 1 run rồi ước tính cả batch trước khi chạy hết. Chạy cả `budget_noise` 0 và 0,5 (lý do ở R-005) |
| C9 | CM | `feat/c9-speed` | Numba nếu batch quá chậm | Đo trước và sau |
| C12 | CM | `feat/c12-service-api` | FastAPI: `POST /runs`, `GET /runs/{id}`, `GET /runs/{id}/results` | Config sai bị từ chối với lỗi rõ ràng |
| C13 | CM | `feat/c13-worker` | Job queue trong Postgres (`FOR UPDATE SKIP LOCKED`), worker, trạng thái, retry | Hai worker không nhận trùng job; worker chết giữa chừng thì job chạy lại |

**Mốc 3:** bảng tỉ lệ quyết định sai cho mọi thiết kế và mức ngân sách, kèm Monte Carlo standard error.

### Tuần 4: công bố

| ID | Ai | Branch | Task | Xong khi |
| :--- | :--- | :--- | :--- | :--- |
| D11 | DS | `feat/d11-report` | Technical report trong `report/` | Biểu đồ có error bars, có mục giới hạn và mục lý thuyết pacing, mỗi con số dẫn mã trong `results.md`, có mục References |
| D12 | DS | `feat/d12-web` | Web app trong `frontend/`: Play, Check, khung Plan và Research. Bản đầu dùng số toy model, tuần 4 thay bằng số thật | Deploy được trên Cloudflare, xài được trên điện thoại, số khớp report, trang Research có danh sách nguồn |
| D15 | DS | `feat/d15-plan` | Xuất `plan.json` từ batch đầy đủ cho trang Plan | Trang Plan hiện tỉ lệ quyết định sai kèm sai số, khớp report |
| D20 | DS | `feat/d20-today` | Trang Today: nhập số đã tiêu tháng này, biết hôm nay nên đặt ngân sách bao nhiêu và ngày nào hết tiền. Không cần simulator | Người quay lại nhập một số cho mỗi campaign và có câu trả lời trong dưới 1 phút, số chỉ lưu trong trình duyệt |
| D21 | DS | `feat/d21-aa-test` | Test A/A trên simulator đầy đủ, và bảng chính với ví lệch đủ 50 seed | Cả 6 kiểu test sát 0 khi hai bản giống hệt, độ phủ ghi vào report. Bảng ví lệch vào report và README |
| D16 | DS | `feat/d16-benchmark` | Benchmark: lệnh chấm estimator, một ví dụ mẫu, hướng dẫn, xuất `benchmark.json` cho trang Research | Người ngoài làm theo README là chấm được |
| C10 | CM | `feat/c10-reproduce` | `make reproduce`, Dockerfile, benchmark | Máy sạch chạy ra đúng số |
| C14 | CM | `feat/c14-cache-limits` | Cache theo hash của config, giới hạn kích thước run, API key cho `POST` | Gửi trùng config không chạy lại; request quá lớn bị từ chối |
| C15 | CM | `feat/c15-service-deploy` | Docker Compose (api, worker, postgres), CI build image, deploy | Máy sạch `docker compose up` là chạy |

**Sau Mốc 3, theo thứ tự** (lý do ở [project-plan.md](project-plan.md), mục Điểm riêng của dự án):

| ID | Ai | Branch | Task | Xong khi |
| :--- | :--- | :--- | :--- | :--- |
| D17 | DS | `feat/d17-decision-map` | Bản đồ quyết định sai: mức ngân sách x kiểu thay đổi (đều, lẫn lộn, advertiser nhỏ tăng và lớn giảm). Tách khen nhầm với chê nhầm | Có hình kèm sai số cho report và trang Plan. Bản thử sớm với model CTR: R-006, đã có hình trên trang Plan |
| D18 | DS | `feat/d18-partial-split` | Chỉ chia ví của advertiser hay hết tiền, chọn bằng dữ liệu pre-period. So với Naive, Budget-Split đủ, và chia ngẫu nhiên cùng số ví | Biết cần chia bao nhiêu ví, và khi nào chia thiếu tệ hơn không chia. Code đã xong, số thử sớm 10 seed ở R-009 |
| D19 | DS | `feat/d19-replay` | Sửa kết quả test Naive bằng log giá thầu | So với Naive (cũng là cách giữ nguyên hệ số pacing) và với Budget-Split. Có trường hợp hỏng. Code đã xong, số thử sớm 10 seed ở R-010 |

D18 và D19 dùng hai chế độ có sẵn trong `engine/simulator.py`: `experiment.split_advs` chọn advertiser nào có hai ví, `bid_writer` ghi mọi giá thầu trước pacing. Log giá thầu rất nặng, chỉ bật cho vài run.

**Stretch:** Lab chạy simulator trong trình duyệt, CUPED (D10, đã xong, R-017), GSP, debiasing theo Liao et al., chia ngân sách nhiều arm hơn để tìm chỗ budget-split hỏng.

## 7. Trễ thì cắt theo thứ tự

1. Stretch, D19, rồi D18.
2. Switchback 1h và 12h, giữ 4h.
3. Deploy công khai của service (giữ chạy được bằng Docker Compose).
4. Cache và giới hạn (C14).
5. Model CTR (D13, D14), quay về `synthetic_lift`.
6. Số thật cho trang Plan (D15), trang giữ trạng thái đang chờ.

Không cắt: Play, Check, Benchmark, ground truth, Naive, Budget-Split, Cluster, Switchback 4h, 3 mức ngân sách, 50 seed, error bars.
