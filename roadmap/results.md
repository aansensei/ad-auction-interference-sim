# Sổ số liệu

Mỗi con số đem ra ngoài (README, report, web, resume) có một mục ở đây. Khi bị hỏi "số này ở đâu ra", mở file này là trả lời được và chạy lại được.

## Loại số

| Loại | Nghĩa | Được dùng ở đâu |
| :--- | :--- | :--- |
| **Chính thức** | Chạy bằng simulator đầy đủ, 50 seed, có sai số | Mọi nơi |
| **Thử sớm** | Chạy bằng bản rút gọn hoặc ít seed | README và web, phải ghi rõ là thử sớm |
| **Dữ liệu giả** | Dữ liệu tự bịa để kiểm tra code | Chỉ trong repo, để biết code chạy đúng. Không dùng làm kết quả |
| **Tính ra** | Phép tính trên các số khác, ghi rõ công thức | Theo loại yếu nhất trong các số dùng để tính |

Con số chưa đo (ước lượng, dự đoán) thì không ghi vào đây và không đem ra ngoài.

## Cách ghi

1. Chạy lệnh trên code đã commit, rồi chép số đúng như màn hình in ra.
2. Ghi đủ: loại, ngày chạy, phiên bản code, lệnh, cỡ dữ liệu, số seed, giới hạn.
3. Số sai hoặc bị thay thì **giữ mục cũ**, ghi "Đã thay bằng R-xxx" và lý do. Biết vì sao từng sai cũng đáng giá.
4. Ghi điều quan sát được riêng với lời giải thích. Lời giải thích chưa kiểm tra thì ghi là chưa kiểm tra.

Mẫu:

```text
### R-xxx: tên ngắn
- Kết quả:
- Loại:
- Chạy ngày, phiên bản:
- Lệnh:
- Cỡ và seed:
- Giới hạn:
- Dùng ở:
```

## Các số hiện có

### R-001: bias của Naive và Budget-Split, toy check

| Ngân sách | Lift thật | Naive đo | Budget-Split đo |
| :--- | :--- | :--- | :--- |
| Dư (loose) | +6,74% | +6,91% | +6,81% |
| Vừa (medium) | -3,57% | +5,36% | -3,07% |
| Thiếu (tight) | 0,00% | +5,16% | +0,02% |

- **Loại:** thử sớm.
- **Chạy ngày, phiên bản:** 23/12/2026, commit `7575d39`.
- **Lệnh:** `python scripts/toy_check.py`
- **Cỡ và seed:** 100 advertiser, 50.000 auction, trung bình 3 seed.
- **Giới hạn:** chưa có khoảng tin cậy, chia nhóm theo auction chứ không theo user, ví dùng pacing equilibrium chứ chưa có PID. Phải tái lập bằng simulator ở Mốc 2.
- **Dùng ở:** README, `project-plan.md`, trang Home và Play.

### R-002: model CTR mới so với cách lấy trung bình, `leak` 0,1

**Đã thay bằng R-003.** `leak` mặc định đổi từ 0,1 xuống 0,01, và lệnh bên dưới giờ chạy với 0,01.

| Seed | Log loss, trung bình | Log loss, model mới | CTR thật của quảng cáo thắng, trung bình | CTR thật, model mới | Model mới tự đoán | Giá trị mỗi auction |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 0 | 0,2173 | 0,2123 | 6,2% | 8,4% | 8,9% | +26% |
| 1 | 0,2195 | 0,2165 | 5,7% | 7,3% | 7,3% | +16% |
| 2 | 0,2186 | 0,2151 | 5,7% | 7,7% | 8,5% | +20% |

Log loss càng thấp càng tốt. Cột cuối là giá trị của model mới so với cách lấy trung bình. Model mới vẫn đoán hơi cao hơn thật ở quảng cáo thắng, dù đã chỉnh lại xác suất.

- **Loại:** dữ liệu giả.
- **Chạy ngày, phiên bản:** 23/12/2026, [pull request 4](https://github.com/aansensei/ad-auction-interference-sim/pull/4).
- **Lệnh:** `python -m scripts.ctr_report --seed 0` (rồi 1 và 2)
- **Cỡ và seed:** 2.000 user, 200 advertiser, 4 chiều, 7 ngày, 100.000 auction mỗi ngày.
- **Giới hạn:** log click tự tạo, không có ví ngân sách. Số này chỉ cho biết model học được, chưa cho biết sàn có thêm doanh thu không. Câu đó để D14 trả lời.
- **Dùng ở:** chưa dùng ở đâu ngoài repo.

### R-003: model CTR mới so với cách lấy trung bình, `leak` 0,01

| Seed | Log loss, trung bình | Log loss, model mới | CTR thật của quảng cáo thắng, trung bình | CTR thật, model mới | Model mới tự đoán | Giá trị mỗi auction |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 0 | 0,2161 | 0,2107 | 6,05% | 7,55% | 7,59% | +18% |
| 1 | 0,2199 | 0,2155 | 5,82% | 7,15% | 7,52% | +18% |
| 2 | 0,2162 | 0,2120 | 5,63% | 7,17% | 7,32% | +17% |

- **Loại:** dữ liệu giả.
- **Chạy ngày, phiên bản:** 24/12/2026, nhánh `feat/d14-model-treatment`.
- **Lệnh:** `python -m scripts.ctr_report --seed 0` (rồi 1 và 2)
- **Cỡ và seed:** 2.000 user, 200 advertiser, 4 chiều, 7 ngày, 100.000 auction mỗi ngày.
- **Giới hạn:** log click tự tạo, không có ví ngân sách, không hãm giá. So các quảng cáo được chọn, chưa phải doanh thu.
- **Dùng ở:** chưa dùng ở đâu ngoài repo.

### R-004: model CTR làm bản mới, chạy trên simulator có ví

Trung bình 3 seed. Số trong ngoặc là số seed quyết định sai.

| Ngân sách | Giá trị cho advertiser | Lift doanh thu thật | Naive | Budget-Split | Cluster | Switchback 4h |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Thiếu (0,4) | +6,3% | 0,0% | +5,1% (3) | 0,0% (0) | 0,0% (0) | +4,6% (3) |
| Vừa (1,0) | +6,3% | -1,9% | +5,4% (3) | -2,5% (0) | -2,1% (0) | +4,6% (3) |
| Dư (2,0) | +8,7% | +5,4% | +8,6% (0) | +4,8% (1) | -1,5% (3) | +7,6% (0) |

Quan sát: model mới đoán click đúng hơn và đem lại nhiều giá trị hơn cho advertiser ở cả ba mức, nhưng doanh thu chỉ tăng khi ví dư. Khi ví vừa hoặc thiếu, Naive và Switchback bảo ship ở cả 3 seed.

- **Loại:** thử sớm.
- **Chạy ngày, phiên bản:** 24/12/2026, nhánh `feat/d14-model-treatment`.
- **Lệnh:** `python -m scripts.model_experiment --seeds 0 1 2 --budgets 0.4 1.0 2.0 --root data/model`
- **Cỡ và seed:** 2.000 user, 200 advertiser, 4 chiều, `leak` 0,01, 7 ngày trước và 14 ngày thí nghiệm, 100.000 auction mỗi ngày, 3 seed.
- **Giới hạn:** chỉ 3 seed, nên chưa nói được tỉ lệ quyết định sai. Cluster dao động rất mạnh khi ví dư. Kết quả ở ví vừa phụ thuộc cách đặt ví, xem R-005. Naive đo cao hơn thật cả khi ví dư (+8,6% so với +5,4%), lý do cũng ở R-005. Không trộn với bảng 50.000 user.
- **Dùng ở:** chưa dùng ở đâu ngoài repo.

### R-005: kết quả đổi thế nào khi đặt ví theo cách khác

Mặc định, ví mỗi advertiser = mức họ tiêu trước đó x hệ số. Ở đây giữ nguyên tổng tiền, chỉ chia lại cho từng advertiser. Trung bình 2 seed.

| Sàn | Hệ số | Cách chia ví | Lift thật | Naive | Budget-Split |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Lift tự đặt, 50.000 user | 1,0 | Đúng mức tiêu cũ | -1,4% | không đo | không đo |
| | 1,0 | Lệch ngẫu nhiên 20% | -0,3% | +5,4% | -0,4% |
| | 1,0 | Lệch ngẫu nhiên 50% | +1,6% | +5,4% | +1,1% |
| | 1,0 | Chia đều | +1,4% | +4,9% | +1,4% |
| | 0,7 | Đúng mức tiêu cũ | 0,0% | +5,2% | -0,3% |
| | 0,7 | Lệch ngẫu nhiên 50% | +0,3% | +5,1% | -0,1% |
| | 0,4 | Lệch ngẫu nhiên 50% | 0,0% | +5,1% | -0,3% |
| | 0,4 | Chia đều | +0,1% | +4,3% | -0,2% |
| Model CTR, 2.000 user | 1,0 | Chia đều | +5,7% | +15,3% | +5,4% |
| | 0,4 | Chia đều | +1,2% | +10,0% | +1,0% |

Quan sát:

- Ví thiếu (0,4 và 0,7) trên sàn 50.000 user: lift thật quanh 0 với mọi cách chia đã thử, Naive vẫn báo khoảng +4% đến +5%.
- Ví vừa (1,0): **dấu của lift thật đổi theo cách chia ví.** Doanh thu chỉ giảm rõ khi ví đúng bằng mức tiêu cũ. Chia khác thì bản mới có lời, và Naive đúng quyết định nhưng đo cao gấp 3 đến 4 lần.
- Sàn 2.000 user có 78 đến 141 trên 200 advertiser nhận ví bằng 0, vì tuần trước họ không thắng lượt nào. Model mới có muốn chọn họ cũng không được, nên R-004 đánh giá thấp model mới.
- Budget-Split lệch ở hệ số 1,0 vì cắt ví: cả hai nửa cùng chạy bản cũ vẫn thu ít hơn cả sàn 1,4%. Cho hai nửa lượt khách giống hệt nhau thì còn 0,3%. Phần lớn chỗ hụt là do nhu cầu hai nửa không đều, tiền kẹt lại ở nửa ít việc.
- Vì sao bản cũ hụt nhiều hơn bản mới (1,3% so với 0,8%): **chưa kiểm tra xong.**
- Naive đo cao ở ví dư với model CTR (R-004): model mới dồn lượt thắng, nên nếu chạy cả sàn thì 18% và 46% advertiser cạn ví, so với 0% ở bản cũ. Trong test chỉ nửa khách dùng model mới nên ví chưa cạn. Bỏ hẳn ngân sách thì hai bên bằng nhau.

- **Loại:** thử sớm.
- **Chạy ngày, phiên bản:** 24/12/2026, `main` tại a5f0c59.
- **Lệnh:** chưa có trong repo, chạy bằng script thử riêng. Kiểu lệch ngẫu nhiên giờ có trong config (`auction.budget_noise`), kiểu chia đều thì chưa.
- **Cỡ và seed:** 25.000 auction mỗi ngày, 7 ngày trước và 14 ngày thí nghiệm, seed 0 và 1. Riêng số cạn ví: 100.000 auction mỗi ngày.
- **Giới hạn:** 2 seed, ít auction hơn R-004. Các cách chia ví là giả định, chưa so với dữ liệu thật.
- **Dùng ở:** chưa dùng ở đâu ngoài repo.

## Đang chờ số

| Số | Cần gì trước |
| :--- | :--- |
| Bảng bias bằng simulator thật, 10 seed | Mốc 2 (C1 đến C6) |
| Tỉ lệ quyết định sai, 4 thiết kế x 3 mức ngân sách, 50 seed | Mốc 3 (C7, D8, D9) |
| Độ phủ CI trên test A/A | Mốc 3 |
| Thời gian chạy 1 run và cả batch | C7 |
| Tỉ lệ quyết định sai khi treatment là model CTR, 50 seed | C7 |
| Bảng chính với ví lệch so với mức tiêu cũ | C7, chạy với `budget_noise` 0,5 |
