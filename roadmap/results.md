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

**Đã thay bằng R-011:** README, web và report giờ dùng số của simulator đầy đủ.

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
- **Dùng ở:** `project-plan.md`, ghi rõ là bản thử.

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
- **Lệnh:** chưa có trong repo, chạy bằng script thử riêng. Kiểu lệch ngẫu nhiên giờ có trong config (`auction.budget_noise`), kiểu chia đều cũng vậy (`auction.budget_mix: 1`).
- **Cỡ và seed:** 25.000 auction mỗi ngày, 7 ngày trước và 14 ngày thí nghiệm, seed 0 và 1. Riêng số cạn ví: 100.000 auction mỗi ngày.
- **Giới hạn:** 2 seed, ít auction hơn R-004. Các cách chia ví là giả định, chưa so với dữ liệu thật.
- **Dùng ở:** chưa dùng ở đâu ngoài repo.

### R-006: bản đồ thử sớm, 3 cách chia ví x 4 mức ví, bản mới là model CTR

**Đã thay bằng R-019**, vì có đủ 50 seed.

`budget_mix` là phần tiền chia đều cho mọi advertiser: 0 là theo mức tiêu cũ, 1 là chia đều. Tổng tiền như nhau. Trung bình 10 seed. "Sai" gồm ship nhầm và bỏ lỡ, theo mốc 0,5%.

| `budget_mix` | Mức ví | Lift thật (thấp nhất đến cao nhất) | Naive, sai | Budget-Split, sai | Cluster, sai | Switchback 4h, sai |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 0 | 0,4 | 0,0% (-0,1 đến 0,0) | +4,5%, 7 | 0,0%, 0 | 0,0%, 0 | +4,8%, 9 |
| | 0,7 | 0,0% (-0,1 đến 0,0) | +4,5%, 7 | 0,0%, 0 | 0,0%, 0 | +4,8%, 9 |
| | 1,0 | -1,6% (-2,7 đến -0,4) | +4,8%, 7 | -1,9%, 0 | -2,9%, 0 | +4,8%, 10 |
| | 2,0 | +5,0% (2,3 đến 6,9) | +8,0%, 1 | +4,6%, 3 | -4,2%, 10 | +7,4%, 0 |
| 0,5 | 0,4 | +2,6% (1,4 đến 4,0) | +18,5%, 0 | +2,5%, 4 | -0,3%, 10 | +15,6%, 0 |
| | 0,7 | +7,6% (6,4 đến 9,1) | +17,9%, 0 | +7,4%, 0 | +1,8%, 9 | +16,3%, 0 |
| | 1,0 | +12,7% (10,8 đến 14,8) | +15,9%, 0 | +12,3%, 0 | +3,8%, 7 | +15,1%, 0 |
| | 2,0 | +8,5% (5,6 đến 10,8) | +11,8%, 1 | +8,5%, 1 | +1,2%, 10 | +11,0%, 0 |
| 1 | 0,4 | +1,1% (-0,2 đến 2,1) | +10,4%, 1 | +1,0%, 6 | 0,0%, 9 | +8,6%, 1 |
| | 0,7 | +3,5% (2,6 đến 5,0) | +13,3%, 0 | +3,3%, 0 | +1,5%, 10 | +11,6%, 0 |
| | 1,0 | +5,3% (3,8 đến 6,0) | +16,0%, 0 | +5,2%, 0 | +3,3%, 9 | +13,9%, 0 |
| | 2,0 | +11,4% (9,0 đến 13,0) | +21,0%, 0 | +11,0%, 0 | +9,4%, 8 | +18,2%, 0 |

Quan sát:

- Model tốt hơn làm doanh thu giảm rõ chỉ khi ví đúng bằng mức tiêu cũ và hệ số 1,0, ở cả 10 seed. Hai cách chia kia không gặp.
- Naive đo cao hơn lift thật ở trung bình của cả 12 ô. Nhưng ship nhầm chủ yếu ở `budget_mix` 0 (21 trên 40). Khi bản mới có lời thật thì Naive ra đúng quyết định với con số quá cao. Lệch nhiều không đồng nghĩa quyết định sai.
- Budget-Split sát lift thật, không ship nhầm lần nào, nhưng bỏ lỡ 14 trên 89 lần nên ship, khi lift thật nhỏ hoặc dao động lớn.
- Vì sao `budget_mix` 0 đặc biệt: bản cũ cho mọi user cùng một điểm, nên mỗi segment một advertiser thắng hoài. Ở seed 0, 20 advertiser giữ 95% tiền và 141 trên 200 có ví bằng 0.

- **Loại:** thử sớm.
- **Chạy ngày, phiên bản:** 24/12/2026, nhánh `feat/d17-early-map`, trên `main` tại a7844bf.
- **Lệnh:** `python -m scripts.model_experiment --seeds 0 1 2 3 4 5 6 7 8 9 --budgets 0.4 0.7 1.0 2.0 --budget-mix 0.5 --auctions-per-day 25000 --root data/map/mix_0.5 --out data/map/mix_0.5.json`, lặp lại với `--budget-mix` 0 và 1. Mỗi lần khoảng 11 phút với 4 tiến trình.
- **Cỡ và seed:** 2.000 user, 25.000 auction mỗi ngày, 7 ngày trước và 14 ngày thí nghiệm, 10 seed, 720 run.
- **Đã kiểm:** tính lại lift thật, Naive và Budget-Split từ file metrics bằng truy vấn riêng, khớp cả 120 thị trường.
- **Giới hạn:** một loại thị trường, một cặp model, bản cũ rất yếu. Cách chia ví là giả định. Chưa phải D17 chính thức.
- **Dùng ở:** bản đồ ở trang Plan và một thẻ ở trang chủ.

### R-007: chỉ chia ví của một số advertiser

`budget_mix` 0,5, hệ số 1,0. Lift theo seed 0, 1, 2.

| Ai có hai ví | Seed 0 | Seed 1 | Seed 2 |
| :--- | :--- | :--- | :--- |
| Lift thật | +12,9% | +12,1% | +10,8% |
| Không ai | +13,5% | +15,5% | +16,5% |
| 25 ví lớn nhất | +23,8% | +24,0% | +26,9% |
| 175 ví còn lại | +9,7% | +11,2% | +11,4% |
| 100 ví ngẫu nhiên | +15,1% | +17,5% | +15,1% |
| Tất cả | +12,1% | +11,7% | +10,9% |

Quan sát:

- Chia 25 ví lớn nhất lệch nhiều hơn hẳn so với không chia ai.
- Tách lift ở seed 0 theo 25 ví lớn và phần còn lại: thật là -0,3 và +13,2, không chia ai là -19,0 và +32,6. Hai chỗ lệch ngược dấu nên bù nhau. Chia ví lớn thì còn -0,6 và +24,4.
- Cho cả hai nhóm dùng cùng model cũ, chia 25 ví lớn nhất chỉ đo ra -0,8%, -0,8% và +1,0%. Vậy con số +24% không phải do bản thân việc chia.
- Nguyên lý chung đã có người chỉ ra (*bias unmasking*, Middleton et al., 2016). Chưa tìm thấy ai chỉ ra cho việc chia ví một phần trong đấu giá quảng cáo.
- Không phải lúc nào cũng vậy. Hệ số 2,0 ở seed 0: thật +8,0%, không chia +8,9%, chia 25 ví lớn +8,4%. Trên sàn lift tự đặt, chia thêm ví thì lệch ít dần.

- **Loại:** thử sớm, chạy bằng script riêng. R-009 làm lại với 10 seed và có lệnh.
- **Chạy ngày, phiên bản:** 24/12/2026, nhánh `feat/d17-early-map`.
- **Cỡ và seed:** như R-006, seed 0 đến 2. Phần tách lift chỉ có seed 0.
- **Dùng ở:** chưa dùng ở đâu ngoài repo.

### R-008: dấu hiệu "ví tràn" trong test chung ví

Lấy mức tiêu mỗi ngày của từng advertiser trong một nhóm, chia cho tỉ lệ auction của nhóm đó để ra mức tiêu nếu chạy cả sàn, rồi cộng phần vượt quá ví. Tính theo % doanh thu mỗi ngày của bản cũ. "Cùng model" là hai nhóm đều dùng bản cũ, để biết mức do ngẫu nhiên.

| `budget_mix` | Seed | Mức ví | Lift thật | Naive | Tràn: nhóm cũ, nhóm mới | Cùng model: nhóm cũ, nhóm mới |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 0,5 | 0 | 0,4 | +1,8% | +18,5% | 13,4%, 22,1% | 1,9%, 1,9% |
| | 0 | 1,0 | +12,9% | +15,6% | 10,4%, 17,5% | 1,8%, 1,8% |
| | 0 | 2,0 | +8,0% | +11,1% | 0,4%, 8,9% | 0,4%, 0,0% |
| | 1 | 0,4 | +3,1% | +17,6% | 15,3%, 23,9% | 3,3%, 3,3% |
| | 1 | 1,0 | +12,1% | +15,5% | 12,0%, 19,0% | 3,0%, 3,1% |
| | 1 | 2,0 | +8,5% | +12,0% | 1,0%, 12,7% | 0,7%, 0,4% |
| 0 | 0 | 0,4 | -0,1% | +5,2% | 2,6%, 5,2% | 1,9%, 1,9% |
| | 0 | 1,0 | -1,2% | +5,3% | 1,9%, 5,1% | 1,7%, 1,4% |

- Phần tràn của nhóm mới luôn cao hơn hẳn mức cùng model. Nó cho biết có tiền bị chuyển, không cho biết lift đúng là bao nhiêu.
- Tìm chưa thấy ai công bố đúng cách này, nhưng mới tìm có giới hạn.
- **Loại:** thử sớm, script riêng. R-009 làm lại với 10 seed ở `budget_mix` 0,5 và có lệnh.
- **Chạy ngày, phiên bản:** 24/12/2026, nhánh `feat/d17-early-map`. Cỡ như R-006.
- **Giới hạn:** 2 seed. Trường hợp thứ 9 (`budget_mix` 0, hệ số 2,0) chưa chạy xong.
- **Dùng ở:** chưa dùng ở đâu ngoài repo.

### R-009: chia ví một phần và ví tràn, 10 seed

**Đã thay bằng R-020**, vì có đủ 50 seed.

`budget_mix` 0,5. Sai số là trung bình của |đo được trừ lift thật|, tính bằng điểm phần trăm. "Tệ hơn" là số sàn có sai số lớn hơn khi không chia ai.

| Ai có hai ví | 0,4: sai số | Tệ hơn | 1,0: sai số | Tệ hơn | 2,0: sai số | Tệ hơn |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Không ai | 15,5 | | 3,5 | | 3,5 | |
| 10 ví lớn nhất | 18,7 | 10/10 | 13,0 | 10/10 | 3,9 | 9/10 |
| 25 ví lớn nhất | 16,5 | 8/10 | 12,8 | 10/10 | 2,9 | 0/10 |
| 50 ví lớn nhất | 15,0 | 2/10 | 9,4 | 10/10 | 1,4 | 1/10 |
| 100 ví lớn nhất | 14,0 | 1/10 | 4,3 | 6/10 | 1,1 | 1/10 |
| 25 ví ngẫu nhiên | 15,6 | 3/10 | 4,7 | 8/10 | 3,4 | 2/10 |
| 100 ví ngẫu nhiên | 14,8 | 3/10 | 4,9 | 7/10 | 2,4 | 0/10 |
| Hay hết tiền trước test | 2,4 | 0/10 | 4,4 | 6/10 | 3,9 | 9/10 |
| Tất cả | 0,2 | 0/10 | 0,5 | 1/10 | 1,1 | 2/10 |

Lift thật trung bình là +2,6%, +12,7% và +8,5%.

Quan sát:

- Ở hệ số 1,0, chia 10, 25 hay 50 ví lớn nhất đều tệ hơn không chia ai ở cả 10 sàn. Tách lift theo 25 ví lớn và phần còn lại: thật là -0,3 và +12,9, không chia ai là -18,5 và +34,0, chia 25 ví lớn là -0,4 và +25,9.
- Ở hệ số 2,0, chia 50 ví lớn nhất (62% số tiền) đã gần bằng chia hết. Ở hệ số 0,4 và 1,0 chưa có cách chọn nào gần bằng chia hết. Nhóm hay hết tiền ở hệ số 0,4 lệch 2,4 điểm, nhưng đó đã là khoảng 177 trên 200 ví.
- Chuyện này làm sai độ lớn, chưa làm sai quyết định. Lift thật ở cả 30 sàn đều trên 0,5%, nên đo quá cao vẫn ra đúng "nên ship". Không chia ai sai 1/30, chia hết sai 5/30, đều là bỏ lỡ bản tốt.
- Ví tràn khi không chia ai: nhóm mới trung bình 23,2%, 19,9%, 12,3% ở ba mức ví. Hai nhóm cùng model: 3,0%, 2,9%, 0,4%. Cả 30 sàn đều vượt mức cùng model cao nhất.
- Độ lớn của ví tràn không nói được sai số. Hệ số 0,4 và 1,0 tràn gần bằng nhau (23,2% và 19,9%), sai số lại là 15,5 và 3,5 điểm.

- **Loại:** thử sớm. Chưa phải số của báo cáo.
- **Lệnh:** `python -m scripts.partial_split --seeds 0 1 2 3 4 5 6 7 8 9 --budgets 0.4 1.0 2.0 --root data/partial --out data/partial/numbers.json --workers 4`
- **Chạy ngày, phiên bản:** 24/12/2026, nhánh `feat/d18-partial-split`.
- **Cỡ và seed:** 25.000 auction mỗi ngày, 14 ngày test, seed 0 đến 9.
- **Kiểm lại:** tính lại 270 lượt test từ file parquet bằng truy vấn riêng, và chạy lại 3 ô bằng code riêng, đều khớp.
- **Giới hạn:** một kiểu sàn, một model. Model cũ cho mọi user cùng điểm với một quảng cáo, nên tiền dồn vào ít advertiser. Mức cùng model chỉ đo 10 lần mỗi mức ví, chưa đủ để nói tỉ lệ báo động nhầm.
- **Dùng ở:** chưa dùng ở đâu ngoài repo.

### R-010: sửa test Naive bằng log giá thầu (Replay), 10 seed

**Đã thay bằng R-021**, vì có đủ 50 seed.

Lấy log giá thầu trước pacing của test Naive đã chạy xong. Mỗi bản được một sàn riêng: chỉ giữ lượt của nhóm đó, chia ví theo tỉ lệ lượt, rồi giải lại hệ số pacing từng ngày. "Sai số" là trung bình của |đo được trừ lift thật|, tính bằng điểm phần trăm. "Phủ" là số lần CI 95% chứa lift thật.

| `budget_mix` | Mức ví | Lift thật | Naive: sai số, phủ | Replay: sai số, phủ | Budget-Split: sai số, phủ |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 0 | 0,4 | 0,0% | 5,3, 2/10 | 0,05, 2/10 | 0,2, 10/10 |
| | 1,0 | -1,6% | 6,6, 1/10 | 1,4, 10/10 | 1,5, 9/10 |
| | 2,0 | +5,0% | 3,6, 5/10 | 1,3, 9/10 | 1,3, 9/10 |
| 0,5 | 0,4 | +2,6% | 15,9, 0/10 | 0,7, 0/10 | 0,2, 10/10 |
| | 1,0 | +12,7% | 3,9, 4/10 | 1,6, 6/10 | 0,5, 10/10 |
| | 2,0 | +8,5% | 3,8, 4/10 | 1,2, 10/10 | 1,1, 9/10 |
| **Cả 60** | | | **6,5, 16/60** | **1,0, 37/60** | **0,8, 57/60** |

| Quyết định, trên 60 | Ship nhầm | Bỏ lỡ bản tốt |
| :--- | :--- | :--- |
| Naive | 14 | 2 |
| Replay | 0 | 4 |
| Budget-Split | 0 | 8 |

Nếu log chỉ giữ vài giá thầu cao nhất (tính trước pacing) của mỗi lượt, độ lệch trung bình (có dấu, điểm phần trăm) là:

| `budget_mix` | Mức ví | Log đủ | 3 giá cao nhất | Chỉ giá cao nhất |
| :--- | :--- | :--- | :--- | :--- |
| 0 | 0,4 | +0,05 | +0,06 | -0,2 |
| | 1,0 | -0,2 | -4,3 | -18,4 |
| | 2,0 | 0,0 | -4,7 | -22,0 |
| 0,5 | 0,4 | +0,7 | +3,0 | +7,4 |
| | 1,0 | +1,6 | -3,6 | -1,6 |
| | 2,0 | +0,4 | +0,3 | -14,2 |

Quan sát:

- Replay gần lift thật hơn Naive ở 56 trên 60 lần. Nó dùng đúng dữ liệu của test Naive, không chạy thêm gì.
- **CI của Replay chưa tin được khi ví chật.** Ở `budget_mix` 0,5 và mức ví 0,4, Replay luôn cao hơn thật 0,4 đến 0,9 điểm, còn CI chỉ rộng 0,8 điểm, nên trượt cả 10 lần. CI chỉ đo may rủi khi chia user, không đo chỗ simulator khác mô hình equilibrium.
- Vì sao có phần lệch đó thì chưa kiểm tra. Simulator chỉnh giá bằng PID mỗi 15 phút và ví có thể cạn giữa ngày, còn Replay giả định hệ số đứng yên cả ngày và tiêu vừa khít.
- Không có log đầy đủ thì đừng dùng: chỉ giữ 3 giá cao nhất đã lệch 3 đến 5 điểm ở 4 trên 6 ô.
- Giữ nguyên hệ số pacing của test rồi so hai nhóm thì chính là Naive, vì giá phải trả là hệ số nhân giá thầu.

- **Loại:** thử sớm. Chưa phải số của báo cáo.
- **Lệnh:** `python -m scripts.replay_experiment --seeds 0 1 2 3 4 5 6 7 8 9 --mixes 0 0.5 --budgets 0.4 1.0 2.0 --root data/replay --out data/replay/numbers.json --workers 5`
- **Chạy ngày, phiên bản:** 24/12/2026, nhánh `feat/d19-replay`.
- **Cỡ và seed:** 25.000 auction mỗi ngày, 14 ngày test, seed 0 đến 9, bản mới là model CTR.
- **Kiểm lại:** 240 file kết quả giống từng dòng với bản đồ R-006. Lift thật, Naive và Budget-Split tính lại bằng SQL đều khớp.
- **Giới hạn:** cần log mọi giá thầu, kể cả bên thua và bên hết tiền. Giả định advertiser không đổi giá vì đang có test, và nền tảng biết ví mỗi ngày. Chưa so với cách sửa của [Liao và Kroer](references.md). Cùng 10 seed cho mọi ô nên 60 lần không độc lập.
- **Dùng ở:** chưa dùng ở đâu ngoài repo.

### R-011: bảng chính, 50 seed, ví bằng mức tiêu cũ

| Ngân sách | Lift thật | Naive đo | Budget-Split đo | Naive sai | Budget-Split sai |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Dư (2,0) | +5,91% | +6,03% | +5,86% | 0/50 | 0/50 |
| Vừa (1,0) | -1,91% | +4,95% | -1,40% | 50/50 | 0/50 |
| Thiếu (0,4) | +0,02% | +4,76% | +0,02% | 50/50 | 0/50 |

Bảng đủ 6 kiểu test với bias, RMSE, độ phủ nằm ở mục 4 của [report](../report/README.md#4-results).

Quan sát:

- Ở ví vừa, bản mới lỗ thật ở cả 50 sàn (-2,72% đến -1,22%), còn Naive báo lời ở cả 50 (+2,81% đến +7,52%).
- Switchback sai 49 hoặc 50 trên 50 ở ví vừa và ví thiếu, block 1, 4 hay 12 giờ đều vậy. Block dài thì lệch ít hơn.
- **Budget-Split chưa quyết sai lần nào, nhưng ở ví vừa luôn cao hơn thật** (trung bình +0,51 điểm, cả 50 sàn), nên CI 95% chỉ chứa số thật 70%. Lý do chưa chứng minh được.
- Cluster ở ví dư lệch +4,22 điểm, dù chỉ quyết sai 1/50.
- 0/50 không có nghĩa là không bao giờ sai: khoảng Wilson 95% là 0% đến 7%.

- **Loại:** chính thức.
- **Chạy ngày, phiên bản:** 24/12/2026, commit `5a7f15e`.
- **Lệnh:** `python -m engine.runner --root data/official --seeds 50 --workers 5`, rồi `python -m analytics.report --root data/official --seeds 50 --source "Full simulator" --out report`
- **Cỡ và seed:** 50.000 user, 200 advertiser, 100.000 auction mỗi ngày, 7 ngày trước và 14 ngày test, `leak` 0,01, seed 0 đến 49. Bản mới đổi giá thầu của mỗi advertiser từ -10% đến +20%.
- **Kiểm lại:** lift thật, Naive, Budget-Split và Switchback 12 giờ tính lại bằng một câu SQL riêng, khớp.
- **Giới hạn:** ví đúng bằng mức tiêu cũ nhân hệ số. Đổi cách đặt ví thì kết luận ở ví vừa đổi theo, xem R-012.
- **Dùng ở:** README, report, trang Overview, Play, Plan và Research.

### R-012: bảng chính với ví lệch, 10 seed

**Đã thay bằng R-016** (đủ 50 seed).

Giống R-011, chỉ khác `budget_noise` 0,5: ví mỗi advertiser lệch ngẫu nhiên khỏi mức tiêu cũ.

| Ngân sách | Lift thật | Naive đo | Budget-Split đo | Naive sai | Budget-Split sai | Cluster sai |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Dư (2,0) | +4,53% | +5,59% | +4,56% | 0/10 | 0/10 | 2/10 |
| Vừa (1,0) | +1,60% | +4,82% | +1,66% | 2/10 | 1/10 | 8/10 |
| Thiếu (0,4) | +0,02% | +4,63% | +0,01% | 10/10 | 0/10 | 0/10 |

Quan sát:

- **Ở ví vừa, dấu của lift thật đổi chiều so với R-011.** Bản mới lời ở cả 10 sàn, nên Naive tuy vẫn thổi phồng 3 điểm mà chỉ quyết sai 2/10. Đem số của R-011 ra ngoài thì phải nói kèm điều này.
- Ở ví thiếu, Naive sai 10/10 dù đặt ví kiểu nào.

- **Loại:** thử sớm, mới 10 seed.
- **Chạy ngày, phiên bản:** 24/12/2026, commit `5a7f15e`.
- **Lệnh:** `python -m engine.runner --root data/official_noise_0.5 --seeds 10 --budget-noise 0.5 --workers 5`
- **Cỡ và seed:** như R-011, seed 0 đến 9.
- **Kiểm lại:** cùng câu SQL với R-011, khớp.
- **Dùng ở:** README, report, một câu ở trang Research.

### R-014: chạy test lâu hơn có đỡ sai không, 10 seed

Chạy 28 ngày thí nghiệm, 3 mức `leak`, rồi cắt lấy 7 và 14 ngày đầu. Lift thật tính trên đủ 28 ngày. Mỗi ô là số sàn quyết sai trên 10, sau 7 / 14 / 28 ngày, ở `leak` 0,01.

| Kiểu test | Ví dư (2,0) | Ví vừa (1,0) | Ví thiếu (0,4) |
| :--- | :--- | :--- | :--- |
| Naive | 0 / 0 / 0 | 10 / 10 / 10 | 10 / 10 / 10 |
| Budget-Split | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 |
| Switchback 4 giờ | 0 / 0 / 0 | 9 / 10 / 10 | 9 / 10 / 10 |
| Cluster | 1 / 1 / 1 | 0 / 0 / 0 | 0 / 0 / 0 |

Quan sát:

- **Chạy lâu hơn không sửa được Naive.** Ở ví vừa nó đọc cao hơn thật 6,81, 6,82 và 6,83 điểm sau 7, 14 và 28 ngày. Thêm ngày chỉ bớt nhiễu, còn chỗ lệch do tranh nhau một ví thì giữ nguyên.
- `leak` 0,03 và 0,1 cho cùng kết luận với mọi kiểu test.
- **Cluster ở ví dư đọc quá cao, và càng nhiều `leak` càng tệ:** +4,1, +9,3 và +17,5 điểm ở `leak` 0,01, 0,03 và 0,1. Quyết định vẫn đúng 9/10 vì bản mới lời thật.

Giới hạn: 0 sai trên 10 vẫn có thể là khoảng 3 trên 10 về lâu dài (khoảng tin cậy 95%). `wrong_decision_se` bằng 0 ở các ô này không có nghĩa là chắc chắn.

- **Loại:** chính thức cho trang Plan, 10 seed, 540 run.
- **Chạy ngày, phiên bản:** 24/12/2026, commit `5a7f15e`.
- **Lệnh:** `python -m engine.runner --root data/official_plan --seeds 10 --plan --workers 5`, rồi `python -m analytics.plan --root data/official_plan --seeds 10 --source "Full simulator, separate 28-day runs" --out frontend/public/data/plan.json`
- **Kiểm lại:** độ lệch của cả 108 dòng tính lại bằng SQL riêng, khớp.
- **Dùng ở:** trang Plan, README, một thẻ ở trang chủ.

### R-015: test A/A trên simulator đầy đủ, 50 seed

Cho cả hai bên dùng cùng một phiên bản (`lift_low` và `lift_high` đều bằng 0), nên lift thật đúng bằng 0. Năm kiểu dùng chung ví chỉ chạy `global_control` một lần mỗi sàn và mỗi mức ví rồi rút 20 bộ nhãn (1.000 lượt test mỗi mức). `budget_split` cắt đôi từng ví nên phải chạy riêng mỗi sàn (50 lượt test mỗi mức).

| Mức ví | Thiết kế | Sàn | Test | Lift TB (se theo sàn) | Độ lệch thật (`spread`) | Sai số báo (`rep_se`) | Tỉ lệ (`ratio`) | Giữ 0 (khoảng 95%) | Báo ship | Lệch lớn nhất |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 2,0 | `naive_user` | 50 | 1.000 | +0,010% (0,009) | 0,00306 | 0,00308 | 1,00 | 95,6% (94,5% đến 96,7%) | 0 | 0,98% |
| 2,0 | `switchback_1h` | 50 | 1.000 | +0,000% (0,002) | 0,00061 | 0,00062 | 0,97 | 95,0% (93,8% đến 96,2%) | 0 | 0,21% |
| 2,0 | `switchback_4h` | 50 | 1.000 | -0,001% (0,002) | 0,00062 | 0,00062 | 0,99 | 94,3% (92,8% đến 95,8%) | 0 | 0,21% |
| 2,0 | `switchback_12h` | 50 | 1.000 | -0,001% (0,002) | 0,00062 | 0,00063 | 0,98 | 96,5% (95,3% đến 97,7%) | 0 | 0,22% |
| 2,0 | `cluster` | 50 | 1.000 | +0,015% (0,009) | 0,00317 | 0,00299 | 1,06 | 95,8% (94,5% đến 97,1%) | 0 | 1,08% |
| 2,0 | `budget_split` | 50 | 50 | -0,032% (0,043) | 0,00305 | 0,00312 | 0,98 | 98,0% (89,5% đến 99,6%) | 0 | 0,63% |
| 1,0 | `naive_user` | 50 | 1.000 | +0,010% (0,009) | 0,00307 | 0,00308 | 1,00 | 95,5% (94,4% đến 96,6%) | 0 | 0,99% |
| 1,0 | `switchback_1h` | 50 | 1.000 | -0,002% (0,002) | 0,00077 | 0,00076 | 1,01 | 93,4% (91,9% đến 94,9%) | 0 | 0,25% |
| 1,0 | `switchback_4h` | 50 | 1.000 | -0,001% (0,002) | 0,00076 | 0,00078 | 0,97 | 95,4% (94,2% đến 96,6%) | 0 | 0,26% |
| 1,0 | `switchback_12h` | 50 | 1.000 | +0,002% (0,003) | 0,00096 | 0,00096 | 1,01 | 95,5% (94,2% đến 96,8%) | 0 | 0,35% |
| 1,0 | `cluster` | 50 | 1.000 | +0,004% (0,005) | 0,00165 | 0,00155 | 1,06 | 95,9% (94,6% đến 97,2%) | 0 | 0,51% |
| 1,0 | `budget_split` | 50 | 50 | -0,019% (0,023) | 0,00165 | 0,00312 | 0,53 | 100,0% (92,9% đến 100,0%) | 0 | 0,29% |
| 0,4 | `naive_user` | 50 | 1.000 | +0,009% (0,009) | 0,00307 | 0,00307 | 1,00 | 95,6% (94,5% đến 96,7%) | 0 | 1,00% |
| 0,4 | `switchback_1h` | 50 | 1.000 | -0,007% (0,008) | 0,00249 | 0,00242 | 1,03 | 94,1% (92,5% đến 95,7%) | 0 | 0,81% |
| 0,4 | `switchback_4h` | 50 | 1.000 | +0,007% (0,008) | 0,00253 | 0,00253 | 1,00 | 94,4% (92,8% đến 96,0%) | 1 | 0,96% |
| 0,4 | `switchback_12h` | 50 | 1.000 | +0,006% (0,008) | 0,00272 | 0,00266 | 1,02 | 94,8% (93,7% đến 95,9%) | 0 | 0,79% |
| 0,4 | `cluster` | 50 | 1.000 | +0,002% (0,002) | 0,00053 | 0,00056 | 0,96 | 96,7% (95,7% đến 97,7%) | 0 | 0,18% |
| 0,4 | `budget_split` | 50 | 50 | -0,010% (0,014) | 0,00100 | 0,00311 | 0,32 | 100,0% (92,9% đến 100,0%) | 0 | 0,21% |

Quan sát:

- Cả 6 thiết kế đều có lift trung bình sát 0, độ phủ của khoảng 95% từ 93,4% đến 100,0%.
- Trên tổng số 15.150 lượt test chỉ có đúng 1 lần báo ship nhầm: `switchback_4h` ở ví thiếu (`seed=34`, lần rút 16, lift +0,96%, khoảng 95% từ +0,60% đến +1,32%).
- Ba dòng `naive_user` gần như giống hệt nhau (+0,009% đến +0,010%, tỉ lệ 1,00, giữ 0 từ 95,5% đến 95,6%) vì dùng cùng tập user và cùng bộ nhãn, nên không phải ba bằng chứng độc lập. Mức -0,044% ở bản thử 10 sàn đã về gần 0 khi đủ 50 sàn.
- **Ở ví vừa (1,0), `budget_split` giữ 0 ở cả 50/50 sàn (Wilson 92,9% đến 100,0%) và có tỉ lệ 0,53.** Ở ví thiếu (0,4) tỉ lệ còn 0,32 (50/50 sàn). Sai số báo (`rep_se`) gần như đứng yên ở 0,00311 đến 0,00312 qua cả ba mức ví, trong khi độ lệch thật giảm từ 0,00305 xuống 0,00165 rồi 0,00100.
- Giải thích cho độ phủ 70% ở R-011: thanh sai số của `budget_split` không hề quá hẹp (thực tế còn quá rộng, an toàn), nên việc chỉ chứa số thật 70% ở ví vừa là do độ lệch thật khoảng +0,51 điểm.
- Giải thích cho tỉ lệ thấp của `budget_split` khi ít tiền (**chưa kiểm tra riêng**): khi ví cạn, hai nửa đều kiếm gần như cùng một số tiền cố định, nhưng cách tính sai số theo nhóm khách không biết điều đó.

- **Loại:** chính thức.
- **Chạy ngày, phiên bản:** 26/12/2026, simulator ở commit `8878228`, script `scripts/aa_test.py` thêm ngay sau commit này.
- **Lệnh:** `python -m scripts.aa_test --seeds 50 --workers 5 --root data/aa --out data/aa/numbers.json`
- **Cỡ và seed:** 50.000 user, 200 advertiser, 100.000 auction mỗi ngày, 7 ngày trước và 14 ngày test, `leak` 0,01, seed 0 đến 49, 20 bộ nhãn cho 5 kiểu dùng chung ví và 1 lần chạy cho `budget_split`.
- **Giới hạn:** chỉ đúng cho kiểu thị trường giả lập này, và `budget_split` chỉ có 1 lần rút nhãn mỗi sàn (50 lượt test thay vì 1.000).
- **Dùng ở:** report mục 4, README.

### R-016: bảng chính với ví lệch, 50 seed

Giống R-011, chỉ khác `budget_noise` 0,5: ví mỗi advertiser lệch ngẫu nhiên khỏi mức tiêu cũ (tổng tiền không đổi).

| Ngân sách | Lift thật | Naive đo | Budget-Split đo | Naive sai | Budget-Split sai | Cluster sai |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Dư (2,0) | +4,90% | +5,84% | +4,85% | 0/50 | 0/50 | 7/50 |
| Vừa (1,0) | +1,59% | +5,06% | +1,58% | 8/50 | 9/50 | 38/50 |
| Thiếu (0,4) | +0,02% | +4,82% | +0,02% | 50/50 | 0/50 | 0/50 |

Ở ngân sách vừa (1,0): **46/50 sàn có lift thật dương** (4 sàn âm; thấp nhất `-0,65%`, cao nhất `+4,33%`), và 42/50 sàn có lift thật trên `+0,5%`.

Quan sát (bảng đủ 6 kiểu test lưu trong `data/official_noise_0.5_report/README.md`):

- **Ở ví vừa, kết luận về dấu vẫn đổi chiều so với R-011, nhưng không phải cả 50 sàn đều lời** (10 sàn đầu của R-012 đều dương, đủ 50 sàn thì còn 46/50 dương và 4 sàn lỗ).
- **Loại sai của Naive và Budget-Split trái ngược nhau ở ví vừa:** Naive lệch `+3,47` điểm (se `0,11%`, độ phủ `0%`) nên luôn báo ship, dẫn đến 8/50 lần ship nhầm (16%, Wilson 8% đến 29%). Budget-Split gần như không lệch (`-0,01` điểm, se `0,04%`, độ phủ `98%`), ship nhầm 0/50 lần, nhưng bỏ lỡ 9/50 bản tốt (18%, Wilson 10% đến 31%). Tổng tỉ lệ sai của Budget-Split (18%) hơi cao hơn Naive (16%) dù không hề ship nhầm lần nào.
- Switchback (1, 4 và 12 giờ) ở ví vừa cũng lệch `+2,61` đến `+3,33` điểm (độ phủ `0%`), ship nhầm 8/50 (16%); ở ví thiếu đều sai 50/50 (100%).
- Cluster bỏ lỡ 38/50 (76%) ở ví vừa và 7/50 (14%) ở ví dư (độ lệch `+3,06` điểm ở ví dư).
- Ngay cả ở ví dư (2,0), Naive lệch `+0,95` điểm (độ phủ chỉ còn `26%`) và Switchback lệch `+0,50` đến `+0,83` điểm (độ phủ `0%` đến `6%`), dù vẫn quyết định đúng 50/50 vì lift thật từ `+2,81%` đến `+7,03%`.
- Ở ví thiếu (0,4), lift thật trung bình `+0,02%` (0/50 trên `+0,5%`, thấp nhất `-0,006%`, cao nhất `+0,140%`): Naive và cả 3 Switchback sai 50/50, Budget-Split và Cluster sai 0/50.

Giải thích cho tỉ lệ bỏ lỡ 18% của Budget-Split ở ví vừa: 9 sàn bị bỏ lỡ có lift thật từ `+0,72%` đến `+1,67%`. Một test không lệch vẫn cần đầu dưới của khoảng 95% vượt `+0,5%`, nên dễ bỏ lỡ các sàn lời vừa phải. Giải thích cho việc Naive mất độ phủ ở ví dư khi ví lệch (**chưa kiểm tra riêng**): đặt ví lệch ngẫu nhiên khiến một số advertiser có ví nhỏ vẫn cạn tiền ở mức 2,0.

- **Loại:** chính thức.
- **Chạy ngày, phiên bản:** 10 seed đầu (240 run) ngày 24/12/2026 ở commit `5a7f15e`; 40 seed sau (960 run) ngày 26/12/2026 ở commit `8878228` (không có `-changed`).
- **Lệnh:** `python -m engine.runner --root data/official_noise_0.5 --seeds 50 --budget-noise 0.5 --workers 5`, rồi `python -m analytics.report --root data/official_noise_0.5 --seeds 50 --source "Full simulator, uneven budgets" --out data/official_noise_0.5_report`
- **Cỡ và seed:** như R-011, seed 0 đến 49, thêm `budget_noise` 0,5.
- **Kiểm lại:** tính lại trực tiếp lift thật, Naive và Budget-Split của cả 50 sàn x 3 mức ví (450 số) bằng DuckDB riêng không import `analytics`; sai lệch lớn nhất `1,004e-13`.
- **Giới hạn:** kiểu lệch ví là giả định (`lognormal`, độ lệch 0,5, giữ tổng tiền), chưa so với dữ liệu doanh nghiệp thật.
- **Dùng ở:** report mục 4, README, trang Research, một thẻ ở trang chủ (`uneven.json`).

### R-017: CUPED trên bảng chính, 50 seed

CUPED lấy 7 ngày trước test để trừ bớt phần may rủi. Chấm trên đúng các run của R-011 và R-016, không chạy lại simulator.

**Budget-Split:**

| Ví | Ngân sách | RMSE thường | RMSE CUPED | Độ phủ thường | Độ phủ CUPED | Sai thường | Sai CUPED |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| Khít | Dư (2,0) | 0,33% | 0,12% | 98% | 96% | 0/50 | 0/50 |
| Khít | Vừa (1,0) | 0,54% | 0,55% | 70% | **4%** | 0/50 | 0/50 |
| Khít | Thiếu (0,4) | 0,10% | **0,26%** | 100% | 56% | 0/50 | 0/50 |
| Lệch | Dư (2,0) | 0,33% | 0,13% | 96% | 94% | 0/50 | 0/50 |
| Lệch | Vừa (1,0) | 0,30% | 0,20% | 98% | 72% | **9/50** | **2/50** |
| Lệch | Thiếu (0,4) | 0,10% | **0,26%** | 100% | 66% | 0/50 | 0/50 |

**Naive** (ví khít): độ lệch gần như giữ nguyên. Vừa +6,86 thành +6,78 điểm, thiếu +4,74 thành +4,68 điểm, vẫn sai 50/50 ở cả hai mức.

Quan sát:

- **CUPED bớt nhiễu, không bớt lệch.** Naive lệch vì chung ví, và 7 ngày trước test không biết gì về chuyện đó.
- **Ví dư thì CUPED đáng dùng:** sai số còn hơn một phần ba, độ phủ vẫn 94% đến 96%.
- **Ví vừa, ví lệch:** quyết định sai giảm từ 9 xuống 2, nhưng độ phủ chỉ còn 72%. Khoảng quá hẹp nên phải nói kèm.
- **Ví vừa, ví khít:** độ lệch +0,51 điểm của Budget-Split còn nguyên, khoảng hẹp lại nên gần như không còn chứa số thật.
- **Ví thiếu thì đừng dùng:** sai số to gấp 2,6 lần. Đã kiểm lý do: ví chia theo tỉ lệ khách nên tiền mỗi nửa cố định, chênh lệch mỗi lượt trước và trong test ngược chiều nhau (tương quan -0,92), trong khi CUPED tính theo nhóm khách lại tưởng là cùng chiều (theta khoảng +0,86).

- **Loại:** chính thức.
- **Chạy ngày, phiên bản:** 28/12/2026, dữ liệu của R-011 và R-016, `analytics/cuped.py` thêm ngay sau commit `728484e`.
- **Lệnh:** `python -m benchmark.run --estimator ours analytics/cuped.py --design budget_split naive_user --root data/official --budget 1.0 --seeds 50`, đổi `--budget` và `--root data/official_noise_0.5` cho các dòng khác.
- **Cỡ và seed:** như R-011 và R-016.
- **Giới hạn:** chỉ làm cho Naive và Budget-Split (chia theo khách). Mới dùng 7 ngày trước test.
- **Dùng ở:** report, trang Research (dòng "With CUPED").

### R-018: benchmark trên simulator đầy đủ, 50 seed

Ba cách tính, hai kiểu test, ví lệch, ngân sách vừa (dữ liệu của R-016).

| Kiểu test | Cách tính | Lệch | RMSE | Độ phủ | Quyết định sai |
| :--- | :--- | ---: | ---: | ---: | ---: |
| Naive | của mình | +3,47% | 3,56% | 0% | 16% |
| Naive | CUPED | +3,38% | 3,46% | 0% | 16% |
| Naive | ví dụ mẫu, so theo ngày | +3,47% | 3,56% | 0% | 16% |
| Budget-Split | của mình | -0,01% | 0,30% | 98% | 18% |
| Budget-Split | CUPED | +0,02% | 0,20% | 72% | 4% |
| Budget-Split | ví dụ mẫu, so theo ngày | -0,01% | 0,30% | 48% | 2% |

- **Đừng chỉ nhìn cột cuối.** Ví dụ mẫu sai ít nhất vì khoảng của nó quá hẹp (độ phủ 48%), nên nó dễ bảo ship, mà ở đây 42/50 sàn đáng ship thật.
- **Không cách tính nào cứu được Naive.**

- **Loại:** chính thức.
- **Chạy ngày, phiên bản:** 28/12/2026, dữ liệu của R-016, code thêm ngay sau commit `728484e`.
- **Lệnh:** `python -m benchmark.run --estimator ours analytics/cuped.py benchmark/example_estimator.py --design naive_user budget_split --root data/official_noise_0.5 --budget 1.0 --seeds 50 --out frontend/public/data/benchmark.json --source "Full simulator, uneven budgets, medium level"`
- **Giới hạn:** một kiểu thị trường, một mức ngân sách.
- **Dùng ở:** trang Research (`benchmark.json`), `benchmark/README.md`.

### R-019: bản đồ với model CTR, 3 cách chia ví x 4 mức ví, 50 seed

Thay R-006. `budget_mix` là phần tiền chia đều: 0 là theo mức tiêu cũ, 1 là chia đều. Mỗi ô ghi lift trung bình, rồi số sàn quyết định sai trên 50 theo mốc 0,5%.

| `budget_mix` | Mức ví | Lift thật (thấp nhất đến cao nhất) | Naive, sai | Budget-Split, sai | Cluster, sai | Switchback 4h, sai |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 0 | 0,4 | 0,0% (-0,1 đến 0,0) | +3,8%, 21 | -0,1%, 0 | 0,0%, 0 | +3,7%, 43 |
|  | 0,7 | 0,0% (-0,2 đến 0,0) | +3,8%, 21 | -0,1%, 0 | 0,0%, 0 | +3,7%, 43 |
|  | 1,0 | -2,0% (-4,0 đến -0,3) | +4,1%, 24 | -1,5%, 0 | -3,5%, 0 | +3,8%, 49 |
|  | 2,0 | +4,3% (+1,8 đến +8,3) | +7,2%, 3 | +4,4%, 22 | -4,1%, 50 | +6,6%, 0 |
| 0,5 | 0,4 | +2,4% (+1,1 đến +4,0) | +17,9%, 0 | +2,2%, 34 | -0,3%, 50 | +15,1%, 0 |
|  | 0,7 | +7,7% (+5,4 đến +9,9) | +17,5%, 0 | +7,5%, 0 | +1,7%, 47 | +15,8%, 0 |
|  | 1,0 | +12,4% (+10,0 đến +15,8) | +15,5%, 0 | +12,0%, 0 | +4,0%, 38 | +14,6%, 0 |
|  | 2,0 | +8,1% (+5,2 đến +12,7) | +11,5%, 1 | +8,7%, 1 | +1,3%, 47 | +10,7%, 0 |
| 1 | 0,4 | +0,6% (-0,6 đến +2,1) | +9,9%, 20 | +0,6%, 25 | -0,6%, 30 | +8,1%, 20 |
|  | 0,7 | +2,9% (+1,2 đến +5,5) | +12,9%, 0 | +2,8%, 2 | +0,4%, 49 | +11,2%, 0 |
|  | 1,0 | +5,1% (+3,2 đến +7,4) | +15,7%, 0 | +5,0%, 0 | +2,7%, 43 | +13,5%, 0 |
|  | 2,0 | +11,4% (+8,2 đến +14,3) | +20,7%, 0 | +11,0%, 0 | +11,6%, 30 | +17,8%, 0 |

Cả 600 lượt mỗi cách test, có 430 lượt nên ship:

| Cách test | Ship nhầm | Bỏ lỡ bản tốt |
| :--- | ---: | ---: |
| Naive | 86 | 4 |
| Budget-Split | 0 | 84 |
| Cluster | 0 | 384 |
| Switchback 4h | 155 | 0 |

Quan sát:

- Khớp hướng với 10 seed cũ. Budget-Split không ship nhầm lần nào, đổi lại hay bỏ lỡ khi lift thật nhỏ hoặc dao động lớn.
- Naive ship nhầm nhiều nhất khi ví theo mức tiêu cũ. Khi ví chia đều và chật, lift thật nằm quanh mốc 0,5% nên cũng sai 20 trên 50.
- Cluster không ship nhầm nhưng bỏ lỡ gần hết bản tốt, nên không dùng được ở đây.
- Ở `budget_mix` 0, mức 0,4 và 0,7 cho gần như cùng một kết quả, nên đừng coi là hai bằng chứng riêng.

- **Loại:** chính thức về số seed, nhưng cỡ sàn nhỏ hơn bảng chính (2.000 user, 25.000 auction mỗi ngày).
- **Lệnh:** như R-006 với seed 0 đến 49, chạy từng nhóm 10 seed rồi gộp `results` theo seed.
- **Chạy ngày, phiên bản:** 28/12/2026, code trên `main` tại 50c87bc.
- **Kiểm lại:** seed 0 đến 9 chạy lại giống hệt R-006.
- **Giới hạn:** một loại thị trường, một cặp model, bản cũ rất yếu.
- **Dùng ở:** bản đồ ở trang Plan, một câu trả lời ở trang chủ, report.

### R-020: chia ví một phần, 50 seed

Thay R-009. `budget_mix` 0,5. Sai số là trung bình của |đo được trừ lift thật|, tính bằng điểm phần trăm. "Tệ hơn" là số sàn có sai số lớn hơn khi không chia ai.

| Ai có hai ví | 0,4: sai số | Tệ hơn | 1,0: sai số | Tệ hơn | 2,0: sai số | Tệ hơn |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Không ai | 15,7 |  | 3,6 |  | 3,7 |  |
| 10 ví lớn nhất | 18,5 | 50/50 | 12,8 | 50/50 | 4,2 | 49/50 |
| 25 ví lớn nhất | 16,5 | 38/50 | 13,1 | 50/50 | 3,2 | 11/50 |
| 50 ví lớn nhất | 15,0 | 10/50 | 9,7 | 50/50 | 1,4 | 1/50 |
| 100 ví lớn nhất | 13,8 | 2/50 | 4,3 | 26/50 | 1,0 | 1/50 |
| 25 ví ngẫu nhiên | 15,7 | 17/50 | 4,4 | 35/50 | 3,5 | 9/50 |
| 100 ví ngẫu nhiên | 15,1 | 14/50 | 5,7 | 40/50 | 2,4 | 1/50 |
| Hay hết tiền trước test | 2,3 | 0/50 | 4,4 | 32/50 | 4,2 | 49/50 |
| Tất cả | 0,2 | 0/50 | 0,5 | 2/50 | 1,0 | 2/50 |

Lift thật trung bình là +2,4%, +12,4% và +8,1%.

Quan sát:

- Ở mức ví 1,0, chia 10, 25 hay 50 ví lớn nhất tệ hơn không chia ai ở **cả 50 sàn**. Chia hết thì sai số chỉ còn 0,5 điểm.
- Ở mức ví 2,0, chia 50 ví lớn nhất (62% số tiền) còn 1,4 điểm, gần bằng chia hết (1,0).
- Chia đúng nhóm hay hết tiền giúp rõ khi ví chật (15,7 còn 2,3), nhưng tệ hơn không chia ở 32/50 sàn mức 1,0 và 49/50 sàn mức 2,0.
- Sai độ lớn, không sai quyết định: cả 150 lượt đều nên ship. Không chia ai bỏ lỡ 1, chia hết bỏ lỡ 35.

- **Loại:** chính thức về số seed, cỡ sàn như R-019.
- **Lệnh:** `python -m scripts.partial_split --seeds 0 1 ... 49 --budgets 0.4 1.0 2.0 --root data/partial --out data/partial50/numbers.json --workers 3`, chạy 5 nhóm 10 seed trên máy Linux của GitHub rồi gộp.
- **Chạy ngày, phiên bản:** 28/12/2026, code trên `main` tại 50c87bc.
- **Kiểm lại:** 3 sàn đầu chạy lại trên Windows giống hệt R-009. So Linux với Windows thì từng sàn lệch tối đa 0,23 điểm, trung bình lệch tối đa 0,01 điểm. Nhiều khả năng vì model học bằng số thực 32 bit, chữ số cuối khác nhau nên vài auction gần hòa đổi người thắng.
- **Giới hạn:** như R-009.
- **Dùng ở:** cái cân ở trang Research, report.

### R-021: sửa test Naive bằng log giá thầu (Replay), 50 seed

Thay R-010. "Phủ" là số lần CI 95% chứa lift thật.

| `budget_mix` | Mức ví | Lift thật | Naive: sai số, phủ | Replay: sai số, phủ | Budget-Split: sai số, phủ |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 0 | 0,4 | 0,0% | 4,0, 24/50 | 0,06, 10/50 | 0,2, 50/50 |
|  | 1,0 | -2,0% | 6,1, 3/50 | 1,2, 50/50 | 1,2, 49/50 |
|  | 2,0 | +4,3% | 3,1, 28/50 | 1,0, 49/50 | 1,1, 49/50 |
| 0,5 | 0,4 | +2,4% | 15,6, 0/50 | 0,7, 3/50 | 0,2, 50/50 |
|  | 1,0 | +12,4% | 3,3, 20/50 | 1,3, 29/50 | 0,5, 50/50 |
|  | 2,0 | +8,1% | 3,4, 22/50 | 0,9, 50/50 | 1,0, 49/50 |
| **Cả 300** | | | **5,9, 97/300** | **0,9, 191/300** | **0,7, 297/300** |

| Quyết định, trên 300 | Ship nhầm | Bỏ lỡ bản tốt |
| :--- | :--- | :--- |
| Naive | 45 | 4 |
| Replay | 0 | 28 |
| Budget-Split | 0 | 57 |

Quan sát:

- Replay gần lift thật hơn Naive ở 278 trên 300 lần, và không ship nhầm lần nào.
- **CI của Replay vẫn chưa tin được khi ví chật:** phủ 191/300. Ở `budget_mix` 0,5 và mức 0,4, Replay cao hơn thật ở cả 50 sàn (0,2 đến 0,9 điểm), chỉ phủ 3/50.
- Chỉ giữ 3 giá cao nhất thì lệch 2,9 đến 5,4 điểm ở 4 trên 6 ô. Cần log đầy đủ.

- **Loại:** chính thức về số seed, cỡ sàn như R-019.
- **Lệnh:** như R-010 với seed 0 đến 49, 5 nhóm 10 seed trên máy Linux của GitHub rồi gộp.
- **Chạy ngày, phiên bản:** 28/12/2026, code trên `main` tại 50c87bc.
- **Kiểm lại:** 10 sàn đầu lệch tối đa 0,06 điểm so với R-010, không đổi quyết định nào.
- **Giới hạn:** như R-010. Cùng 50 seed cho mọi ô nên 300 lần không độc lập.
- **Dùng ở:** report.

### R-022: bản đồ quyết định sai, 50 seed

Ba kiểu thay đổi x ba mức ví x hai cách đặt ví, trên simulator đầy đủ. Đều: mọi advertiser +5%. Lẫn lộn: từ -10% đến +20%, chia ngẫu nhiên. Nhỏ tăng: cùng các mức đó, advertiser nhỏ nhất nhận mức tốt nhất. Mỗi ô ghi độ lệch (điểm phần trăm), rồi số lần ship nhầm và bỏ lỡ trên 50.

| Ví | Thay đổi | Mức ví | Lift thật | Naive | Budget-Split | Cluster | Switchback 4h |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Khớp mức cũ | Đều | 2,0 | +5,0% | +0,1, 0, 0 | 0,0, 0, 0 | +3,7, 0, 0 | 0,0, 0, 0 |
| Khớp mức cũ | Đều | 1,0 | +1,3% | +3,8, 0, 0 | +0,5, 0, 0 | +0,1, 0, 0 | +3,4, 0, 0 |
| Khớp mức cũ | Đều | 0,4 | 0,0% | +5,0, 50, 0 | 0,0, 0, 0 | 0,0, 0, 0 | +4,5, 50, 0 |
| Khớp mức cũ | Lẫn lộn | 2,0 | +5,9% | +0,1, 0, 0 | -0,1, 0, 0 | +4,2, 0, 1 | 0,0, 0, 0 |
| Khớp mức cũ | Lẫn lộn | 1,0 | -1,9% | +6,9, 50, 0 | +0,5, 0, 0 | -0,6, 0, 0 | +6,2, 50, 0 |
| Khớp mức cũ | Lẫn lộn | 0,4 | 0,0% | +4,7, 50, 0 | 0,0, 0, 0 | 0,0, 0, 0 | +4,3, 50, 0 |
| Khớp mức cũ | Nhỏ tăng | 2,0 | -2,6% | +0,2, 0, 0 | -0,1, 0, 0 | -0,8, 0, 0 | +0,1, 0, 0 |
| Khớp mức cũ | Nhỏ tăng | 1,0 | -4,7% | +1,7, 0, 0 | +0,5, 0, 0 | -1,4, 0, 0 | +1,4, 0, 0 |
| Khớp mức cũ | Nhỏ tăng | 0,4 | -0,1% | -3,1, 0, 0 | 0,0, 0, 0 | 0,0, 0, 0 | -3,0, 0, 0 |
| Lệch | Đều | 2,0 | +4,8% | +0,3, 0, 0 | 0,0, 0, 0 | +3,3, 0, 0 | +0,2, 0, 0 |
| Lệch | Đều | 1,0 | +2,6% | +2,5, 0, 0 | 0,0, 0, 0 | +0,6, 0, 4 | +2,1, 0, 0 |
| Lệch | Đều | 0,4 | 0,0% | +5,1, 50, 0 | 0,0, 0, 0 | 0,0, 0, 0 | +4,5, 50, 0 |
| Lệch | Lẫn lộn | 2,0 | +4,9% | +0,9, 0, 0 | 0,0, 0, 0 | +3,1, 0, 7 | +0,7, 0, 0 |
| Lệch | Lẫn lộn | 1,0 | +1,6% | +3,5, 8, 0 | 0,0, 0, 9 | +0,2, 0, 38 | +3,1, 8, 0 |
| Lệch | Lẫn lộn | 0,4 | 0,0% | +4,8, 50, 0 | 0,0, 0, 0 | 0,0, 0, 0 | +4,3, 50, 0 |
| Lệch | Nhỏ tăng | 2,0 | -2,8% | +0,3, 0, 0 | 0,0, 0, 0 | -1,0, 0, 0 | +0,2, 0, 0 |
| Lệch | Nhỏ tăng | 1,0 | -2,5% | -0,4, 0, 0 | 0,0, 0, 0 | -0,6, 0, 0 | -0,5, 0, 0 |
| Lệch | Nhỏ tăng | 0,4 | -0,1% | -3,1, 0, 0 | 0,0, 0, 0 | 0,0, 0, 0 | -3,0, 0, 0 |

Quan sát:

- Cả 900 lượt mỗi cách: Naive và Switchback 4h ship nhầm 258, Budget-Split ship nhầm 0 và bỏ lỡ 9, Cluster ship nhầm 0 và bỏ lỡ 50.
- Ví chật mà thay đổi trông có vẻ tốt thì Naive và Switchback sai cả 50 sàn.
- Advertiser lớn bị thiệt thì không cách nào ship nhầm. Ví chật, Naive còn báo lỗ khoảng 3 điểm trong khi gần như không đổi gì.
- Trong 342 sàn đáng ship, Naive thấp hơn thật nhiều nhất 0,54 điểm. Nên bảng này chưa nói được khi nào Naive bỏ lỡ bản tốt.

- **Loại:** chính thức.
- **Lệnh:** `python -m scripts.decision_map --seeds 50 --workers 5 --root data/decision_map --exact data/official --uneven data/official_noise_0.5 --figures data/decision_map`. Dòng "Lẫn lộn" đọc từ R-011 và R-016.
- **Chạy ngày, phiên bản:** 28 và 29/12/2026, nhánh `feat/d17-decision-map`. Sàn 35 đến 49 trừ 39 chạy trên máy Linux của GitHub, còn lại trên Windows.
- **Kiểm lại:** sàn 0 chạy trên cả hai máy khớp tới 15 chữ số. Đếm lại ship nhầm và bỏ lỡ từ khoảng tin cậy bằng code riêng, khớp cả 72 ô.
- **Giới hạn:** ba kiểu thay đổi do mình đặt ra, không phải mọi kiểu. Dữ liệu mô phỏng.
- **Dùng ở:** report, README.

### R-013: thời gian chạy

- Một run trung bình 30 giây khi chạy 5 tiến trình. 1.200 run hết khoảng 2 tiếng và 11 GB.
- **Loại:** chính thức, đo từ `seconds` trong 1.200 file `run.json` của R-011. Máy có làm việc khác cùng lúc.
- **Dùng ở:** README.

### R-023: giá của việc chia ví khi không có gì thay đổi, 50 seed

Hai bản giống hệt nhau. Số là doanh thu sàn của Budget-Split so với không chia gì.

- 100.000 đấu giá mỗi ngày, 50 sàn mỗi mức. Mức 0,4: -0,12%. 0,7: -0,12%. 0,9: -0,15%. 1,0: -0,89%. 1,1: -0,34%. 1,3: -0,07%. 2,0: -0,01%.
- Mức 1,0, 10 sàn mỗi cỡ: 25.000 đấu giá -1,72%. 400.000 đấu giá -0,46%.
- Giải thích (tiền thừa ở ví này không sang được ví kia) chưa được kiểm tra.
- **Loại:** chính thức cho dòng 50 sàn, thử sớm cho hai cỡ 10 sàn.
- **Lệnh:** `python -m scripts.split_cost --seeds 50 --workers 6 --out data/split_cost/numbers.json`.
- **Chạy ngày, phiên bản:** 31/12/2026, nhánh `feat/money`.
- **Dùng ở:** report.

### R-024: cách test nào đem lại nhiều tiền nhất, 50 seed

Doanh thu tăng trung bình so với không đổi gì. 900 lượt mỗi cách, 342 thay đổi tốt, 252 xấu.

| Tính trong | 28 ngày | 90 ngày | 180 ngày | 365 ngày |
| :--- | ---: | ---: | ---: | ---: |
| Naive A/B | +0,91% | +1,21% | +1,28% | +1,32% |
| Budget-Split | +0,78% | +1,24% | +1,34% | +1,39% |
| Cluster | +0,82% | +1,17% | +1,25% | +1,29% |
| Switchback 4h | +0,85% | +1,19% | +1,27% | +1,31% |
| Ship hết, không test | +0,64% | +0,64% | +0,64% | +0,64% |

- Tỷ lệ thay đổi xấu mà từ đó test lời hơn ship hết (Naive, Budget-Split, Cluster, Switchback): 28 ngày 29, 34, 34, 31%. 365 ngày 3, 4, 12, 3%.
- **Không cách nào thắng ở mọi trường hợp.** Budget-Split trừ Naive sau 365 ngày: dương khi ví vừa (+0,248 điểm), ngân sách khớp (+0,182), thay đổi lẫn lộn (+0,254). Âm ở các trường hợp còn lại. Sau 28 ngày âm ở mọi trường hợp.
- Chọn trên sàn 0 đến 24, chấm trên sàn 25 đến 49: cùng một cách thắng ở cả 4 độ dài.
- **Loại:** thử sớm (thăm dò). Bộ thay đổi do mình đặt ra, số gộp phụ thuộc vào tỷ lệ các trường hợp.
- **Lệnh:** `python -m scripts.decision_map --seeds 50 --workers 6 --root data/money_map --exact data/official --uneven data/official_noise_0.5` rồi `python -m scripts.money --numbers data/money_map/numbers.json --out data/money_map/money.json --figure report/figures/money.png`.
- **Chạy ngày, phiên bản:** 31/12/2026 và 01/01/2027, nhánh `feat/money`. Loạt dừng hai lần và chạy tiếp từ sàn đã lưu.
- **Dùng ở:** report.

### R-025: sàn khó hơn thì kết luận nào còn đúng, 20 seed

Hai kiểu sàn: dồn giờ (giờ đông gấp 30 lần giờ vắng, sàn thường gấp 3) và có ông lớn (10 advertiser đáng giá nhất được nhân giá trị 12 lần). So với cùng 20 seed của sàn thường.

| Doanh thu mất khi chia ví, mức | 0,4 | 0,9 | 1,0 | 1,1 | 2,0 |
| :--- | ---: | ---: | ---: | ---: | ---: |
| Thường | 0,12% | 0,15% | 0,88% | 0,34% | 0,01% |
| Dồn giờ | 0,12% | 0,16% | 0,90% | 0,37% | 0,01% |
| Có ông lớn | 0,12% | 0,13% | 0,66% | 0,08% | 0,00% |

Quyết định (ví khớp, 3 loại thay đổi, 3 mức ví, 180 lượt mỗi cách), số bản xấu ra mắt nhầm / số bản tốt bỏ lỡ:

| Cách test | Thường | Dồn giờ | Có ông lớn |
| :--- | ---: | ---: | ---: |
| Naive A/B | 20 / 0 | 20 / 0 | 17 / 0 |
| Budget-Split | 0 / 0 | 0 / 0 | 0 / 22 |
| Cluster | 0 / 1 | 0 / 2 | 0 / 29 |
| Switchback 4h | 20 / 0 | 19 / 0 | 18 / 0 |

- Có ông lớn: nửa khoảng 95% của Budget-Split rộng 1,81 điểm (thường 0,60). 20 trong 22 bản bỏ lỡ ở mức ví 1,0.
- Tiền 365 ngày, Budget-Split trừ Naive: +0,19 (thường), +0,18 (dồn giờ), +0,02 ± 0,04 (có ông lớn). Sau 28 ngày: -0,10, -0,11, -0,13.
- Mức 1,1 trừ mức 0,9: thường mất thêm 0,19 điểm, có ông lớn mất ít hơn 0,05 điểm.
- **Loại:** thử sớm (thăm dò). Mỗi kiểu sàn mới thử một mức, 20 sàn.
- **Lệnh:** `python -m scripts.stress --seeds 20 --workers 9` (cần số của R-023 và R-024).
- **Chạy ngày, phiên bản:** 01/01/2027, nhánh `feat/stress`. Đổi số luồng một lần và chạy tiếp từ việc đã lưu.
- **Dùng ở:** report.

## Đang chờ số

Không còn số nào của DS đang chờ.
