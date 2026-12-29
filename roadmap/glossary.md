# Từ điển: chúng ta đang làm gì

Cả hai đọc file này trước khi code. Thuật ngữ giữ tiếng Anh, giải thích bằng tiếng Việt.

## 0. Cả dự án trong một ví dụ

Số dưới đây là minh họa, không phải kết quả chạy.

1. Một advertiser có ví 100 đô mỗi ngày và luôn tiêu hết.
2. Sàn có model CTR cũ (Control) và model mới (Treatment).
3. **Cả sàn dùng model cũ:** advertiser tiêu 100 đô. **Cả sàn dùng model mới:** vẫn tiêu 100 đô. Lift thật về revenue là 0%.
4. **A/B test chia đôi user:** hai nhóm chung ví. Model mới làm giá thầu cao hơn, nên nhóm Treatment lấy 51,25 đô, nhóm Control còn 48,75 đô.
5. A/B test báo Treatment hơn khoảng 5%. Con số đó là tiền chuyển từ nhóm này sang nhóm kia.

Dự án dựng sàn này bằng code, chạy bước 3 để biết đáp án, chạy bước 4 theo 4 kiểu khác nhau, rồi xem kiểu nào trả lời đúng.

## 1. Sàn quảng cáo

| Thuật ngữ | Nghĩa | Trong dự án |
| :--- | :--- | :--- |
| Impression | Một lần quảng cáo hiện ra cho một user | Mỗi auction là một impression |
| Auction | Các advertiser ra giá để giành một impression | `algorithms/auction.py` |
| Advertiser | Người mua quảng cáo | Có `value`, ví ngân sách, segment |
| CTR | Xác suất user click | Từ embedding của user và advertiser |
| Value per click | Advertiser thấy một click đáng bao nhiêu tiền | `value` |
| Bid | Giá ra cho một impression | `mu x value x pred_ctr` |
| First-price | Người thầu cao nhất thắng và trả đúng giá mình ra | Cơ chế chính |
| GSP | Người thắng trả theo giá người thứ hai | Stretch |
| Reserve price | Giá sàn, thầu thấp hơn bị loại | `reserve_price` |
| Budget | Số tiền tối đa một ngày | Nguyên nhân gây bias |
| Revenue | Tổng tiền sàn thu được | **Metric chính** |

## 2. Pacing

| Thuật ngữ | Nghĩa |
| :--- | :--- |
| Pacing | Giảm giá thầu để ví không hết sớm trong ngày |
| Pacing multiplier (`mu`) | Số trong (0, 1] nhân vào giá thầu. Bằng 1 nghĩa là không cần hãm |
| Pacing equilibrium | Bộ `mu` ổn định: ai hãm thì tiêu vừa hết ví, ai tiêu chưa hết thì không hãm. Dùng làm đáp án để kiểm tra pacing |
| PID controller | Chỉnh `mu` theo độ lệch giữa tiền đã tiêu và tiền nên tiêu. Cách chính trong dự án |
| Dual Mirror Descent | Cách chỉnh `mu` từ góc tối ưu hóa. Stretch |

## 3. Model: phần machine learning

| Thuật ngữ | Nghĩa |
| :--- | :--- |
| `true_ctr` | CTR thật, chỉ simulator biết. Dùng để rút click |
| `pred_ctr` | CTR sàn dự đoán. Dùng để đặt giá và chọn người thắng |
| Baseline (Control) | CTR trung bình của mỗi advertiser, có làm trơn để advertiser ít dữ liệu không ra số cực đoan |
| Matrix factorization (Treatment) | Học một vector cho mỗi user và mỗi advertiser, tích vô hướng của hai vector đưa qua sigmoid cho ra CTR. Đây là phần matrix methods của cả hai |
| Click log | Dữ liệu (user, advertiser, có click không) do simulator sinh ra để train |
| Exploration | Một phần nhỏ auction chọn advertiser ngẫu nhiên, để log không chỉ có người hay thắng |
| Log loss | Đo dự đoán xác suất sai bao nhiêu trên dữ liệu chưa train. Thấp hơn là tốt hơn |
| Calibration | Dự đoán 5% thì có đúng khoảng 5% click không |
| Offline và online | Offline: đo trên log. Online: đo khi model thật sự quyết định auction |

**Model giúp ích ở đâu**

- Treatment trở thành một thay đổi thật: model mới chọn người thắng khác, lift không còn do mình đặt.
- Cho phép hỏi: model tốt hơn offline thì online có kiếm thêm tiền không, và A/B test có đo đúng không.
- Nếu model đoán cao hơn thật, giá thầu tăng và revenue tăng giả. Vì vậy luôn xem calibration cùng revenue.

Model không trả lời câu hỏi thay cho thiết kế thí nghiệm. Nó là thứ được đem ra thử.

## 4. Thí nghiệm

| Thuật ngữ | Nghĩa |
| :--- | :--- |
| A/B test | Chia ngẫu nhiên làm hai nhóm, so kết quả |
| Treatment, Control | Nhóm dùng cái mới, nhóm dùng cái cũ |
| SUTVA | Giả định: kết quả của một đơn vị không bị ảnh hưởng bởi việc đơn vị khác ở nhóm nào |
| Interference | SUTVA bị vỡ. Ở đây vỡ qua ví chung |
| Ground truth | Đáp án đúng: cả sàn Treatment so với cả sàn Control |
| Estimand | Đại lượng muốn biết: lift tương đối của revenue per auction |
| Estimator | Công thức ước lượng estimand từ dữ liệu thí nghiệm |
| Naive user-level | Chia theo user, ví chung |
| Advertiser Cluster | Chia theo nhóm advertiser ít cạnh tranh chéo nhau |
| Switchback | Cả sàn đổi qua lại giữa hai arm theo khung giờ |
| Budget-Split | Chia cả user lẫn ví làm đôi, hai nửa không đụng nhau |
| `leak` | Tỉ lệ advertiser cạnh tranh sang segment khác. Càng cao thì Cluster càng sai. Mặc định 0,01, chạy thêm 0,03 và 0,1 |
| Carryover | Khung trước ảnh hưởng khung sau, ví dụ ví đã bị tiêu |

## 5. Thống kê

| Thuật ngữ | Nghĩa |
| :--- | :--- |
| Seed | Số khởi tạo ngẫu nhiên. Mỗi seed là một lần chạy lại thế giới |
| Monte Carlo | Chạy nhiều seed rồi tổng hợp |
| Bias | Trung bình estimator lệch khỏi đáp án bao nhiêu |
| Variance | Estimator dao động bao nhiêu giữa các lần chạy |
| RMSE | Gộp cả bias và variance |
| Standard error (SE) | Độ không chắc của một ước lượng |
| Confidence interval (CI) | Khoảng quanh ước lượng |
| CI coverage | Tỉ lệ lần CI 95% thật sự chứa đáp án. Nên gần 95% |
| Power | Xác suất phát hiện được một hiệu ứng có thật |
| Cluster-robust SE | SE tính đúng khi dữ liệu trong cùng đơn vị randomize giống nhau |
| Block bootstrap | Lấy mẫu lại theo khối (ví dụ khung giờ) để ra CI |
| CUPED | Dùng dữ liệu trước thí nghiệm để giảm variance. Giảm nhiễu chứ không giảm bias (R-017) |
| SRM | Tỉ lệ chia nhóm lệch bất thường, dấu hiệu router có bug |
| A/A test | Hai nhóm giống hệt nhau. Kết quả phải quanh 0 |
| Launch decision error | Thí nghiệm bảo ship mà thật ra không nên, hoặc ngược lại. Ship khi cận dưới của CI trên 0,5%, và nên ship khi lift thật trên 0,5% |

## 6. Kỹ thuật

| Thuật ngữ | Nghĩa |
| :--- | :--- |
| Parquet | Định dạng file theo cột, nhỏ và đọc nhanh |
| DuckDB | Chạy SQL trực tiếp trên file Parquet |
| Deterministic replay | Cùng config và seed thì ra cùng kết quả |
| Bid log replay (D19) | Lấy log giá thầu của test đã chạy xong, cho mỗi bản một ví riêng rồi tính lại. Khác với deterministic replay ở trên |
| API | Cổng để chương trình khác gửi yêu cầu |
| Job queue, worker | Yêu cầu chạy lâu được xếp hàng, tiến trình riêng lấy ra chạy |
| `FOR UPDATE SKIP LOCKED` | Lệnh Postgres để hai worker không lấy trùng một job |
| Cache | Đã chạy config này rồi thì trả kết quả cũ |
| CI, CD | Tự động chạy test khi push, tự động deploy |
| Branch, pull request | Nhánh làm riêng một task, và yêu cầu gộp vào `main` sau khi người kia xem |

## 7. Ai cần nắm gì

Cả hai phải giải thích được mục 0, mục 4 và phần "Model giúp ích ở đâu". DS nắm sâu mục 3 đến 5. CM nắm sâu mục 1, 2 và 6.
