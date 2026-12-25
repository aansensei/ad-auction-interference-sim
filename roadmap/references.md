# Tài liệu tham khảo và phần inference

Mỗi tài liệu giải quyết gì, mình lấy gì từ nó, và đọc xong phải trả lời được gì. Thuật ngữ xem ở [glossary.md](glossary.md).

Hai paper chính mới được đọc phần abstract, phần mở đầu và các đoạn mô tả thiết kế, chưa đọc chứng minh. Bài Switchback mới đọc abstract và phần mở đầu. Bài CUPED được tóm tắt theo kiến thức chung, chưa đối chiếu bản gốc.

## 1. Liu, Mao, Kang: Budget-split Design (LinkedIn)

[PDF](https://arxiv.org/pdf/2012.08724v1), [arXiv:2012.08724](https://arxiv.org/abs/2012.08724)

- **Vấn đề:** trong marketplace, chia ngẫu nhiên theo người mua hay người bán đều bị bias, vì nhóm này lấy phần của nhóm kia (cannibalization).
- **Ý tưởng:** chia user thành hai bucket, chia ngân sách mỗi campaign theo tỉ lệ bucket. Kết quả là hai thị trường độc lập, mỗi thị trường một arm.
- **Vì sao không chỉ dùng switchback:** hiệu ứng có thể kéo từ khung giờ này sang khung sau (carryover), khó phân tích.
- **Lưu ý khi viết report:** dữ liệu thật của họ cho thấy Naive đo cao hơn khoảng một đến hai lần, và họ chưa gặp trường hợp bias làm đổi dấu. Simulator của mình có đổi dấu ở ngân sách vừa khi ví bằng mức tiêu cũ (R-011), nhưng không đổi dấu khi ví lệch (R-012). Viết ra ngoài thì nói cả hai.
- **Mình lấy:** thiết kế Budget-Split.
- **Đọc:** abstract, phần 1, 2.2 (ví dụ 1), 2.3, 3. Chi tiết trang và giải thích: [reading-guide-ds.md](../reference/reading-guide-ds.md), [reading-guide-cs-math.md](../reference/reading-guide-cs-math.md).
- **Trả lời được:** vì sao chia ví thì hết bias? Vì sao phải chia cả user?

## 2. Liao và cộng sự: Interference Among First-Price Pacing Equilibria (Columbia, Meta, ICLR 2025)

[PDF](../reference/papers/liao-et-al-2024-first-price-pacing.pdf), [arXiv:2402.07322](https://arxiv.org/abs/2402.07322)

- **Vấn đề:** Budget-Split đúng, nhưng chia ngân sách nhiều lần thì mỗi phần quá nhỏ, thị trường hoạt động khác đi. Số experiment chạy được vì vậy bị giới hạn.
- **Ý tưởng:** chia thị trường thành các submarket gần như tách biệt, chạy budget-split song song trong từng submarket. Họ mô hình thị trường bằng first-price pacing equilibrium, rồi đề xuất cách khử phần bias bậc một do submarket không tách hẳn.
- **Một kết quả đáng chú ý:** trên 99 experiment thật, thiết kế song song và budget-split chuẩn cho cùng kết luận (dương, trung tính, âm) trong 75% trường hợp ở mức tin cậy 90% (paper ghi mức tối đa có thể đạt ở mức tin cậy đó là 81,5%). Đây là lý do dự án đo bằng quyết định đúng hay sai.
- **Mình lấy:** mô hình pacing equilibrium, ý tưởng submarket cho thiết kế Cluster.
- **Stretch:** phương pháp khử bias.
- **Đọc:** abstract và phần 1. CM đọc thêm phần định nghĩa pacing equilibrium.
- **Trả lời được:** pacing equilibrium là gì? Submarket không tách hẳn thì sao?

## 3. Bojinov, Simchi-Levi, Zhao: thiết kế Switchback

[arXiv:2009.00148](https://arxiv.org/abs/2009.00148)

- **Ý tưởng:** khi không chia được user, đổi cả hệ thống qua lại giữa hai arm theo thời gian, gán ngẫu nhiên từng khung.
- **Vấn đề chính:** carryover, và số khung ít nên variance lớn.
- **Mình lấy:** thiết kế Switchback với khung 1h, 4h, 12h.
- **Trả lời được:** khung dài hơn hay ngắn hơn thì đánh đổi gì?

## 4. Deng và cộng sự: CUPED (Microsoft, 2013)

- **Ý tưởng:** phần dao động của metric đoán được từ dữ liệu trước thí nghiệm thì trừ đi. Với metric $Y$ và cùng metric đó trước thí nghiệm $X$:

$$Y_{\text{cuped}} = Y - \theta (X - \bar{X}), \quad \theta = \frac{\text{Cov}(Y, X)}{\text{Var}(X)}$$

- **Lưu ý:** giảm variance, **không sửa bias do interference**.
- **Mình lấy:** stretch, cho Switchback.

## 5. Phần inference của dự án

Inference ở đây là **suy luận thống kê**: từ dữ liệu một lần thí nghiệm, kết luận hiệu ứng thật là bao nhiêu và chắc đến đâu.

| Bước | Làm gì |
| :--- | :--- |
| 1. Estimand | Lift tương đối của revenue per auction khi cả sàn đổi model |
| 2. Ground truth | Chạy global control và global treatment trên cùng arrivals |
| 3. Point estimate | So hai arm theo từng thiết kế |
| 4. Standard error và CI | Tính theo **đơn vị randomize**, không theo auction: user bucket, segment, hoặc khung giờ |
| 5. Quyết định | Cận dưới của CI trên 0,5% thì ship |
| 6. Đánh giá thiết kế | Qua 50 seed: bias, variance, RMSE, coverage, tỉ lệ quyết định sai |

Hai điều dễ sai:

- **Đếm auction làm cỡ mẫu** khiến CI hẹp giả, vì các auction của cùng user hay cùng khung giờ không độc lập.
- **CI hẹp không có nghĩa là đúng.** Naive A/B có thể rất chắc chắn về một con số bị bias.

Dự án không dùng "inference" theo nghĩa phục vụ model (latency, ONNX). Model CTR chỉ train và dự đoán ngay trong simulator.

## 6. Ai đã làm gần giống mình

Hiện tượng chung ví làm A/B test bị lệch **không phải phát hiện của dự án**. Bảng này để biết phần nào đã có người làm, và để dẫn nguồn khi dùng ý của họ.

| Công trình | Họ đã làm gì | Mình khác ở đâu |
| :--- | :--- | :--- |
| [Basse et al. (2016)](https://arxiv.org/abs/1605.09171) | Chỉ ra ngân sách làm A/B test đấu giá bị lệch, và gợi ý tách túi tiền riêng cho mỗi nhóm, trước bài Budget-Split | Mình so nhiều kiểu test và chấm bằng quyết định ship |
| [Johari et al. (2024)](https://arxiv.org/abs/2410.06580) | Hỏi đúng câu "lệch thì quyết định có sai không", cho hàng tái sử dụng được như phòng cho thuê | Ví tiền có thể cạn, nên hai bản khác nhau vẫn thu bằng nhau |
| [Johari et al. (2023)](https://arxiv.org/abs/2310.17165) | Vẽ vùng mà A/B test giá báo ngược dấu | Mình vẽ cho đấu giá quảng cáo có ví |
| [Bright et al. (2025)](https://arxiv.org/abs/2205.02274) | Lấy dữ liệu A/B test đã chạy, giải lại hai thế giới rồi trừ nhau (Two-LP), cho bài toán ghép cặp | Replay (D19) đem ý này sang đấu giá có ví. Họ cũng đã nói hai chỗ lệch ngược dấu có thể bù nhau |
| [Liao & Kroer (2023)](https://arxiv.org/abs/2301.02276) | Thống kê cho A/B test đã chia ví, trong mô hình pacing equilibrium | Mình xét cả test chưa chia ví |
| [Shekhar & Howard (2026)](https://arxiv.org/abs/2605.25290) | So nhiều kiểu test, gồm cả 4 kiểu của mình, bằng điểm rủi ro | Mình chạy đấu giá có ví và chấm bằng tỉ lệ quyết định sai |
| [Badanidiyuru (2026)](https://arxiv.org/abs/2605.31036) | Chỉ ra bằng lý thuyết và ví dụ số: có ngân sách thì model đoán tốt hơn vẫn có thể làm giảm doanh thu. Để ngỏ câu "chuyện này thường xảy ra cỡ nào trong mô phỏng" | D14, D17: đo nó xảy ra lúc nào, và kiểu A/B test nào phát hiện được |
| [Menon et al. (2011)](https://doi.org/10.1145/2020408.2020436) | Dùng matrix factorization với hàm logistic để đoán click quảng cáo, bảng trang web x quảng cáo | Mình chọn và viết model D13 trước khi biết bài này, sau đó mới thấy công thức gần giống. Ghi ở đây để không nói model là điểm mới |
| [Blake & Coey (2014)](https://doi.org/10.1145/2600057.2602837) | Test trên sàn đấu giá có hai chỗ lệch ngược chiều nhau, qua giá và qua số lượng | Mình gặp hai nhóm advertiser lệch ngược chiều vì chung ví (R-007) |
| [Middleton et al. (2016)](https://doi.org/10.1093/pan/mpw015) | Gọi tên *bias unmasking*: bỏ một chỗ lệch thì chỗ lệch ngược chiều lộ ra, kết quả tệ hơn. Dùng cho dữ liệu quan sát | Nguyên lý này không mới. D18 đo nó khi chỉ chia ví một phần |
| [Restelli & Garcia Alvarado (2026)](https://engineering.zalando.com/posts/2026/09/scaling-reliable-experimentation-in-two-sided-adtech-marketplace.html), Zalando | Dùng Budget-Split thật, chia ví của mọi campaign tham gia | D18 hỏi: chỉ chia ví của một số advertiser thì sao |

Tên bài đầy đủ theo APA 7: [reference/README.md](../reference/README.md).

Mới tìm kiếm có giới hạn, nên chỉ được nói "chưa tìm thấy ai làm", không nói "đầu tiên".

Mô hình thị trường của toy check là first-price pacing equilibrium của [Conitzer et al. (2022)](https://arxiv.org/abs/1811.07166).

## 7. Quy tắc dẫn nguồn

Áp dụng cho README, report, web và resume.

1. Dùng ý, công thức, định nghĩa hay con số của người khác thì dẫn nguồn **ngay tại chỗ đó**, kèm link.
2. Viết theo **APA 7**. Trong bài ghi (Liu et al., 2021), cuối bài có danh sách xếp theo họ tác giả. Có bản đăng chính thức thì dẫn bản đó, chưa có thì dẫn arXiv. Chép từ trang gốc, không chép lại từ bài khác hay từ kết quả tìm kiếm, vì tên và danh sách tác giả có thể sai.
3. Chỉ dẫn bài đã mở ra đọc đoạn liên quan. Chưa đọc thì chưa dẫn.
4. Viết bằng lời của mình. Trích nguyên văn thì để trong ngoặc kép.
5. Số của mình dẫn mã trong [results.md](results.md). Không để người đọc lẫn số của mình với số của paper.
6. README và report có mục **References** ở cuối. Web có danh sách nguồn ở trang Research, và chỗ nào dùng ý của paper thì link tới đó.
7. Ở README và trang Research, dưới mỗi nguồn ghi một hai câu mình học được gì từ nó, viết lại bằng lời của mình.
8. Danh sách đầy đủ nằm ở [reference/README.md](../reference/README.md). Thêm bài mới thì thêm ở đó trước, rồi tới chỗ dùng nó.
