# Tài liệu tham khảo và phần inference

Mỗi tài liệu giải quyết gì, mình lấy gì từ nó, và đọc xong phải trả lời được gì. Thuật ngữ xem ở [glossary.md](glossary.md).

Hai paper chính mới được đọc phần abstract, phần mở đầu và các đoạn mô tả thiết kế, chưa đọc chứng minh. Hai tài liệu bổ trợ được tóm tắt theo kiến thức chung, chưa đối chiếu bản gốc.

## 1. Liu, Mao, Kang: Budget-split Design (LinkedIn)

[PDF](../reference/papers/liu-mao-kang-2021-budget-split.pdf), [arXiv:2012.08724](https://arxiv.org/abs/2012.08724)

- **Vấn đề:** trong marketplace, chia ngẫu nhiên theo người mua hay người bán đều bị bias, vì nhóm này lấy phần của nhóm kia (cannibalization).
- **Ý tưởng:** chia user thành hai bucket, chia ngân sách mỗi campaign theo tỉ lệ bucket. Kết quả là hai thị trường độc lập, mỗi thị trường một arm.
- **Vì sao không chỉ dùng switchback:** hiệu ứng có thể kéo từ khung giờ này sang khung sau (carryover), khó phân tích.
- **Lưu ý khi viết report:** dữ liệu thật của họ cho thấy Naive đo cao hơn khoảng một đến hai lần, và họ chưa gặp trường hợp bias làm đổi dấu. Toy check của mình có đổi dấu ở ngân sách vừa, nên coi đó là giả thuyết cần simulator xác nhận.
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

## 3. Bojinov và cộng sự: thiết kế Switchback (Management Science)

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
| 5. Quyết định | CI nằm hoàn toàn trên 0 thì ship |
| 6. Đánh giá thiết kế | Qua 50 seed: bias, variance, RMSE, coverage, tỉ lệ quyết định sai |

Hai điều dễ sai:

- **Đếm auction làm cỡ mẫu** khiến CI hẹp giả, vì các auction của cùng user hay cùng khung giờ không độc lập.
- **CI hẹp không có nghĩa là đúng.** Naive A/B có thể rất chắc chắn về một con số bị bias.

Dự án không dùng "inference" theo nghĩa phục vụ model (latency, ONNX). Model CTR chỉ train và dự đoán ngay trong simulator.
