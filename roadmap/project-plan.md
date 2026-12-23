# Project Plan (2 người, 4 tuần)

Chưa quen thuật ngữ thì đọc [glossary.md](glossary.md) trước. Paper và phần inference: [references.md](references.md).

Task theo tuần ở [roadmap](README.md), chi tiết kỹ thuật ở [system-architecture.md](system-architecture.md).

## 1. Dự án này làm gì

### Câu chuyện (tình huống minh họa, không phải chuyện có thật)

Một team ads vừa train model dự đoán CTR mới. Offline, nó đoán đúng hơn model cũ. Họ A/B test: một nửa user dùng model mới, một nửa dùng model cũ. Sau hai tuần, nhóm model mới có doanh thu cao hơn 5%. Cả phòng đồng ý ship.

Một tháng sau khi ship cho 100% user, doanh thu không tăng mà giảm.

Không ai tính sai. Lỗi nằm ở cách test: mỗi advertiser chỉ có một ví, và hai nhóm tiêu chung ví đó. Nhóm model mới giành được nhiều tiền hơn từ nhóm cũ, nên trông thắng. Khi cả sàn dùng model mới thì không còn nhóm nào để giành nữa.

Câu hỏi của dự án bắt đầu từ đây: **cách test nào đã báo trước được chuyện này, và ở mức ngân sách nào thì cách test cũ bắt đầu nói dối?**

### Giải thích

Trên các nền tảng quảng cáo, mỗi advertiser có một ngân sách ngày. Khi công ty A/B test một thuật toán mới, nhóm Treatment và nhóm Control **tiêu chung một ví**. Nhóm này tiêu nhiều hơn thì nhóm kia còn ít hơn. Kết quả A/B test vì vậy có thể sai, đôi khi sai cả dấu.

Chúng ta xây một sàn đấu giá giả lập. Vì tự dựng, ta chạy được hai thế giới "100% thuật toán mới" và "100% thuật toán cũ" để biết đáp án đúng, điều không làm được ngoài đời. Sau đó ta chạy 4 kiểu thí nghiệm và xem kiểu nào đoán đúng.

**Câu hỏi duy nhất:** *Với mỗi thiết kế thí nghiệm, ta ship nhầm (hoặc bỏ nhầm) một thuật toán với tần suất bao nhiêu khi ngân sách của advertiser từ dư chuyển sang thiếu?*

## 2. Vì sao đáng làm

- **Vấn đề có thật:** LinkedIn (Liu et al.) và Meta (Liao et al.) đều công bố paper về đúng vấn đề này. Xem [reference/README.md](../reference/README.md).
- **Đo bằng quyết định, không chỉ bằng bias:** người ra quyết định cần biết "có nên ship không", nên metric đầu bảng là tỉ lệ quyết định sai.
- **Kết quả thử ban đầu** (từ `scripts/toy_check.py`, bản rút gọn, chưa phải kết quả chính thức):

| Ngân sách | Revenue lift thật | Naive A/B đo | Budget-Split đo |
| :--- | :--- | :--- | :--- |
| Dư (loose) | +6,74% | +6,91% | +6,81% |
| Vừa (medium) | **-3,57%** | **+5,36%** | -3,07% |
| Thiếu (tight) | 0,00% | +5,16% | +0,02% |

Ở mức medium, Naive A/B bảo ship, trong khi thật ra thuật toán làm giảm doanh thu.

Bản thử này dùng first-price pacing equilibrium, 100 advertiser, 50.000 auction, 3 seed, chưa có confidence interval, chưa có PID. Project thật phải tái lập được hiện tượng này bằng simulator đầy đủ.

## 3. Người xem nhận được gì

| Sản phẩm | Ai dùng | Nội dung |
| :--- | :--- | :--- |
| **Simulator (CLI)** | Người clone repo | Chạy thí nghiệm theo `config.yaml`, `make reproduce` sinh lại số trong report |
| **Technical report** | Recruiter, người làm experimentation | Vì sao từng thiết kế đúng hay sai, kèm biểu đồ có error bars |
| **Experiment service** | Người dùng API, nhà tuyển dụng SWE | Gửi config, chạy thí nghiệm qua hàng đợi, lấy kết quả |
| **Web app** | Recruiter, người chạy ads, data scientist, researcher | Play (đoán ship hay không), Check (kiểm tra test của mình), Plan (chọn kiểu test trước khi chạy), Research (cách đo và bảng điểm) |
| **Benchmark** | Researcher | Chấm estimator của họ với đáp án đúng |

Web app là trang tĩnh trong `frontend/`, deploy bằng Vercel, nên chạy được cả khi service tắt. Chi tiết từng phần ở mục 0.1 của [roadmap](README.md). Simulator và estimators thì người phụ trách phải tự giải thích được từng dòng.

## 4. Trạng thái hiện tại

- [x] Plan, architecture, paper tham khảo.
- [x] `scripts/toy_check.py` chạy được, kiểm tra hiện tượng.
- [x] Market, traffic, router, writer (D1 đến D5).
- [x] Hàm đấu giá first-price (C1).
- [x] Simulator chưa có ví (C2).
- [ ] Ví ngân sách và pacing (C4): **chưa có**. Đây là phần đang quyết định Mốc 2.
- [x] Web app: bản đầu trong `frontend/`, chưa deploy. Play dùng số toy model, Plan và Research chờ simulator.
- [x] Analytics (D6 đến D9) và model CTR (D13): có code và test, mới chạy trên dữ liệu giả.
- [ ] Report: **chưa có**.

## 5. Các quyết định thiết kế đã chốt

| Quyết định | Lý do |
| :--- | :--- |
| Metric chính là **revenue per auction**, clicks là phụ | Lift đều cho mọi advertiser thì clicks gần như không bias, revenue mới lộ |
| Treatment đổi CTR **khác nhau theo advertiser** (đều trong -10% đến +20%, trung bình +5%) | Giống một ranking model mới: người thắng auction thay đổi |
| **Treatment cuối cùng là model CTR mới** (matrix factorization so với CTR trung bình); lift giả định chỉ để kiểm tra pipeline | Model đổi người thắng thật, lift không do mình đặt |
| Mô phỏng **7 ngày pre-period + 14 ngày thí nghiệm**, ngân sách reset mỗi ngày, 100.000 auction mỗi ngày | Switchback cần nhiều block, CUPED cần pre-period |
| Budget-Split chia **user thành 2 bucket**, chia ngân sách theo tỉ lệ bucket, random bucket nhận treatment | Theo Liu et al. |
| Cluster randomize theo **segment của advertiser**, market có tham số `leak` cho cạnh tranh chéo segment | Segment càng tách biệt thì thiết kế này càng đúng |
| Ngân sách do runner tính từ một lần chạy không giới hạn | Tránh phụ thuộc vòng giữa market và simulator |
| Phần chính dùng 50.000 user, phần có model CTR dùng 2.000 user | 50.000 user thì mỗi người quá ít click để model học. Xem lại nếu tăng số auction mỗi ngày |
| First-price là chính, GSP là stretch | Bớt scope |
| Không làm: ONNX, LightGBM, gRPC, bid shading | Không trả lời câu hỏi chính |

**Đổi hoặc thêm quyết định:** sửa bảng này trong một pull request, ghi lý do và điều gì xảy ra thì xem lại.

**Còn phải chốt**

| Câu hỏi | Các lựa chọn | Chốt trước |
| :--- | :--- | :--- |
| Khi nào thì ship? | Cận dưới của CI lớn hơn 0 (architecture doc và code analytics), hoặc lift lớn hơn 0,5% (Play đang dùng, vì số toy chưa có CI). DS nghiêng về 0,5%: khi mọi ví cạn, lift thật bằng 0, nên mốc 0 biến sai số làm tròn thành "nên ship" | Bảng kết quả chính ở Mốc 3 |
| `leak` mặc định bao nhiêu? | Giữ 0,1, hoặc hạ xuống 0,01. Thử sớm 4 seed, 5.000 auction một ngày, chưa có ví: với 0,1 mỗi auction có khoảng 19 đối thủ khác segment so với 10 cùng segment, và Cluster báo +26% trong khi lift thật là +6,6%. Với 0 thì Cluster khớp | C5, vì đổi `leak` phải calibrate lại ngân sách |

### Điểm riêng của dự án

Bias do chung ví đã có người nghiên cứu ([references.md](references.md), mục 6). Phần mình thêm, xếp theo thứ tự ưu tiên:

1. **Bản đồ quyết định sai (D17).** Ví cạn cỡ nào, thay đổi kiểu nào thì Naive khen nhầm bản dở, và khi nào chê nhầm bản tốt.
   - Ví dụ tính tay: một advertiser có ví 400 đô, bản nào cũng tiêu hết 400. Lift thật bằng 0. Bản mới trả giá cao hơn 5%, hai nhóm chung một ví, nên Naive báo +5%.
   - Liu et al. viết là chưa gặp trường hợp đổi dấu, nhưng có thể xảy ra khi thay đổi giúp nhóm cạn ví và hại nhóm dư ví. Mình tìm xem nó xảy ra lúc nào.
2. **Chia ví một phần (D18).** Budget-Split chia ví của mọi advertiser. Nếu chỉ chia ví của những ai hay hết tiền thì có đủ không? Chia thiếu thì có tệ hơn không chia không?
3. **Replay (D19).** Test Naive đã chạy xong thì sửa lại bằng log giá thầu được không, và khi nào thì cách sửa này hỏng.

Cả ba là **giả thuyết**, cần simulator có ví. Ra kết quả ngược lại thì vẫn báo cáo.

### Dự án không khẳng định điều gì

Giữ mục này đi kèm mọi lần giới thiệu dự án (report, web, resume).

- Không nói mình phát hiện ra bias do chung ví, và không nói "đầu tiên".
- Mọi con số đến từ **sàn giả lập**, không phải dữ liệu của công ty nào.
- Kết quả đúng cho các mức ngân sách, độ cạnh tranh và cách đấu giá đã chạy. Không suy ra mọi sàn quảng cáo đều vậy.
- Trang Check đưa ra **dấu hiệu cảnh báo**, không kết luận test của người dùng sai.
- Model CTR để tạo ra một treatment thật, không phải để so với model tốt nhất hiện nay.

## 6. Phân công

- **DS:** dữ liệu vào và phân tích ra (market, traffic, router, writer, model CTR, estimators, report, web demo).
- **CM (CS + Math), hướng SWE:** lõi đấu giá (simulator, auction, pacing, runner, CI) và experiment service (backend).

Mỗi người có một phần để kể riêng: DS kể thiết kế thí nghiệm và thống kê, CM kể simulator hiệu năng cao và hệ thống chạy job.

Mỗi người review PR của người kia, và phải giải thích được phần của nhau khi phỏng vấn.

## 7. Roadmap

Task, branch, mốc hằng tuần, thứ tự cắt và hướng dẫn đọc paper: [roadmap](README.md).

## 8. Cách làm việc

- Mỗi task một branch, mở PR, người kia review.
- Mỗi người chỉ sửa file mình sở hữu. Đổi interface thì nhắn trước.
- Cuối tuần họp ở mốc đồng bộ.
- Số nào đưa vào README, report, web hay resume phải sinh ra từ code trong repo và có mã trong [results.md](results.md).
