# Roadmap

Dự án làm gì và vì sao: [docs/project-plan.md](docs/project-plan.md). Thiết kế kỹ thuật: [docs/system-architecture.md](docs/system-architecture.md).

**DS** = causal inference. **CM** = CS + Math.

## 1. Bắt đầu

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

Có, nhưng không đọc hết. Danh sách và link: [reference/README.md](reference/README.md).

| Tài liệu | Ai | Đọc gì | Khi nào |
| :--- | :--- | :--- | :--- |
| Liu et al. (Budget-Split) | **Cả hai, bắt buộc** | Abstract, phần 1, phần 2.3 (switchback), phần 3 (budget-split) | Ngày 1 |
| Liao et al. (Pacing equilibrium) | **Cả hai** abstract và phần 1. CM đọc thêm phần mô hình pacing | Chứng minh chỉ cần khi làm stretch debiasing | Ngày 2, phần mô hình ở tuần 2 |
| Bojinov et al. (Switchback) | DS | Phần thiết kế và estimator | Trước D8 |
| Deng et al. (CUPED) | DS | Toàn bài, ngắn | Trước D10 |

Không đọc reference vẫn code được tuần 1, nhưng sẽ không trả lời được vì sao Budget-Split đúng.

## 3. Backend, frontend, deploy

**Không chia backend và frontend.** Dự án là một pipeline chạy offline, kết quả là file. Không có người dùng đăng nhập, không có dữ liệu cần ghi, nên backend không giải quyết gì.

| Phần | Ở đâu | Công nghệ |
| :--- | :--- | :--- |
| Simulator | `engine/`, `algorithms/` | Python |
| Analytics | `analytics/` | Python, DuckDB |
| Web demo | `web/` | HTML và JavaScript tĩnh, đọc `web/data/results.json` |

**Deploy:** chỉ deploy web demo, bằng **GitHub Pages** (miễn phí). Workflow `.github/workflows/pages.yml` tự chạy khi `web/` thay đổi trên `main`. Một lần duy nhất phải bật tay: repo Settings, Pages, Source chọn "GitHub Actions". Simulator không deploy, ai muốn chạy thì clone.

## 4. CI/CD

- **CI** (`ci.yml`): mỗi push và pull request vào `main` chạy `ruff check` và `pytest`.
- **CD** (`pages.yml`): deploy `web/`. Chưa chạy cho đến khi có trang ở task D12.
- Chỉ merge khi CI xanh.

## 5. Branch

Mỗi task một branch, đã tạo sẵn trên GitHub. Trước khi bắt đầu, cập nhật branch theo `main`:

```powershell
git fetch origin
```

```powershell
git switch feat/d1-market
```

```powershell
git merge origin/main
```

Xong thì mở pull request vào `main`, người kia review, merge, xóa branch.

## 6. Task

### Ngày 1 và 2 (làm chung, không cần branch)

- [ ] **S1** Đọc project plan, architecture doc và phần bắt buộc ở mục 2.
- [ ] **S2** Chạy `scripts/toy_check.py`, giải thích được cho nhau vì sao ra bảng trong README.
- [ ] **S3** Chốt chữ ký hàm và schema trong architecture doc.
- [ ] **S4** Thêm `pyarrow`, `duckdb` vào `requirements.txt`.

### Tuần 1: chạy được từ đầu đến cuối

| ID | Ai | Branch | Task | Xong khi |
| :--- | :--- | :--- | :--- | :--- |
| D1 | DS | `feat/d1-market` | `algorithms/market.py`: low-rank CTR, segment, value, lift | Cùng seed ra cùng market, lift trung bình gần +5% |
| D2 | DS | `feat/d2-traffic` | `engine/traffic.py`: Poisson không đồng nhất | Số arrival mỗi giờ khớp đường cường độ |
| D3 | DS | `feat/d3-router-basic` | Router: global control, global treatment, naive | Test tỉ lệ chia theo user |
| D4 | DS | `feat/d4-writer` | `engine/writer.py`, `scripts/mock_data.py` | Ghi đúng schema metrics |
| C1 | CM | `feat/c1-auction` | `algorithms/auction.py`: first-price, reserve | Unit test các trường hợp biên |
| C2 | CM | `feat/c2-simulator` | `engine/simulator.py`, chưa giới hạn ngân sách | Chạy 1 ngày 100k auction |
| C3 | CM | `feat/c3-replay` | Test deterministic replay | Cùng seed ra cùng nội dung bảng |

**Mốc 1:** một lệnh chạy global control và global treatment, ra revenue lift.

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
| D10 | DS | `feat/d10-cuped` | CUPED từ pre-period | Báo cáo variance trước và sau |
| C7 | CM | `feat/c7-runner` | Runner đa tiến trình, 50 seed | Full batch bằng một lệnh |
| C8 | CM | `feat/c8-dual-mirror` | Dual Mirror Descent | So với PID và equilibrium |
| C9 | CM | `feat/c9-speed` | Numba nếu batch quá chậm | Đo trước và sau |

**Mốc 3:** bảng tỉ lệ quyết định sai cho mọi thiết kế và mức ngân sách, kèm Monte Carlo standard error.

### Tuần 4: công bố

| ID | Ai | Branch | Task | Xong khi |
| :--- | :--- | :--- | :--- | :--- |
| D11 | DS | `feat/d11-report` | Technical report trong `report/` | Biểu đồ có error bars, có mục giới hạn |
| D12 | DS | `feat/d12-web` | Web demo trong `web/` | Deploy được, xem được trên điện thoại, số khớp report |
| C10 | CM | `feat/c10-reproduce` | `make reproduce`, Dockerfile, benchmark | Máy sạch chạy ra đúng số |
| C11 | CM | `feat/c11-theory` | `docs/theory.md` | DS đọc hiểu được |

**Stretch:** GSP, debiasing theo Liao et al., chia ngân sách nhiều arm hơn để tìm chỗ budget-split hỏng.

## 7. Trễ thì cắt theo thứ tự

1. Stretch.
2. Web demo (D12).
3. Dual Mirror Descent (C8), giữ PID.
4. CUPED (D10).
5. Switchback 1h và 12h, giữ 4h.

Không cắt: ground truth, Naive, Budget-Split, Cluster, Switchback 4h, 3 mức ngân sách, 50 seed, error bars.
