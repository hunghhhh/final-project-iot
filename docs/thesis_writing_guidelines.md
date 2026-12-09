# Thesis Writing Guidelines (Industry-Oriented Track)

> **Tài liệu ghi nhớ cấu trúc & yêu cầu viết Khóa luận Tốt nghiệp** cho đồ án:
> *Smart Predictive Maintenance System for Industrial Motors Using Machine Learning and Real-Time Telemetry*
> *(Hoặc tên đề tài gốc: Machine Learning in Anomaly Detection for Data Streams of Industrial IoT Systems)*

---

## 1. Định hướng chung & Quy tắc trình bày

* **Khung lựa chọn:** **Industry-Oriented Undergraduate Thesis Structure** *(Khung 1 — Định hướng Công nghiệp / Ứng dụng)*.
  * *Khung 2 (Standard Structure of a Scientific Undergraduate Thesis — hướng nghiên cứu học thuật):* **Không sử dụng**.
* **Bản chất đề tài theo Khung 1:**
  * Không đặt nặng việc cải tiến/phát minh thuật toán mới mà tập trung vào **tái sử dụng công nghệ và mô hình có sẵn**, kết hợp để **giải quyết một bài toán phần mềm / hệ thống thông tin công nghiệp cụ thể**.
* **Mức độ tuân thủ khung:**
  * Không bắt buộc rập khuôn 100%, giữ **khoảng 80% cấu trúc chuẩn**.
  * Cho phép gộp hoặc sắp xếp lại một số tiểu mục (ví dụ gộp `1.2`, `1.3`, `1.5`, hoặc ẩn/hiện `3.4`) miễn logic thuyết phục.
* **Ngôn ngữ báo cáo:** Tiếng Anh học thuật rõ ràng (theo chuẩn tài liệu dự án trong [constitution.md](file:///D:/IOT/iot-motor-monitoring/.specify/constitution.md)).

---

## 2. Cấu trúc chi tiết & Ghi chú từng Chương (7 Chương + Phụ lục)

### Acknowledgements *(Optional)*
* Lời cảm ơn giảng viên hướng dẫn, khoa/bộ môn và những người hỗ trợ quá trình làm đồ án.

---

### Chapter 1: Introduction
*Các tiểu mục gợi ý:*
* `1.1 Industrial Background`
* `1.2 Problem Statement`
* `1.3 Objectives of the Project`
* `1.4 Scope`
* `1.5 Development Approach`
* `1.6 Thesis Structure`

> [!IMPORTANT]
> **Ghi chú bắt buộc cho Chapter 1:**
> * Phần **Problem (`1.2`)** phải trả lời rõ: **Tại sao cần xây dựng hệ thống này?** và **Hệ thống giải quyết được vấn đề gì?** *(chuyển từ bảo trì bị động/định kỳ sang giám sát thời gian thực + cảnh báo sớm + khóa an toàn tự động)*.
> * Có thể **gộp `1.2`, `1.3` và `1.5` thành 1 mục** hoặc sắp xếp lại thứ tự cho mạch lạc nếu cần.

---

### Chapter 2: Technology Overview
*Các tiểu mục:*
* `2.1 Core Technologies and Tools`
* `2.2 System and Industry Architectures`
* `2.3 Technology Comparison and Selection`
* `2.4 Supporting Development Tools`

> [!IMPORTANT]
> **Ghi chú bắt buộc cho Chapter 2 (Literature Review về công nghệ):**
> * Phải đi đúng trình tự: **Khảo sát & tóm tắt các công nghệ hiện thời trước $\rightarrow$ So sánh ưu/nhược điểm $\rightarrow$ Sau đó mới đề xuất chọn công nghệ nào cho dự án và giải thích rõ LÝ DO lựa chọn**.
> * *Ánh xạ công nghệ thực tế trong dự án:*
>   * Edge Simulation: Python 3.11 + `python-socketio` vs thiết bị phần cứng thật (ESP32/STM32).
>   * Giao thức truyền thông: WebSocket (Socket.IO hai chiều, 2 Hz) + HTTP REST API (Fastify $\leftrightarrow$ FastAPI) vs MQTT / polling HTTP thuần túy.
>   * Backend & Lưu trữ: Node.js + TypeScript + Fastify + Prisma ORM + SQLite (sẵn sàng chuyển PostgreSQL).
>   * AI / ML Models: Isolation Forest (`scikit-learn`) + LSTM Autoencoder (`PyTorch`) trên dữ liệu chuẩn CWRU Bearing Dataset (so với OC-SVM, LOF, hoặc các mô hình nặng).
>   * Frontend SCADA: React 18 + TypeScript + Vite + TailwindCSS + Recharts.

---

### Chapter 3: System Analysis
*Các tiểu mục:*
* `3.1 Business and Workflow Analysis`
* `3.2 Functional and Non-Functional Requirements`
* *(Có thể thêm `3.3 Use Cases / Data Flow` nếu cần cho đủ mạch)*
* `3.4 Industry Standards and Technical Constraints` *(Có thể có hoặc bỏ tùy cấu trúc hệ thống; với hệ thống IIoT nên giữ để nêu chuẩn rung động ISO 10816, giới hạn nhiệt cách điện Stator, tốc độ đồng bộ CWRU 1797 RPM / 60Hz và độ trễ xử lý $< 500\text{ ms}$).*

> [!IMPORTANT]
> **Ghi chú bắt buộc cho Chapter 3:**
> * Phân tích rõ **nghiệp vụ vận hành của hệ thống** (luồng từ máy $\rightarrow$ chip $\rightarrow$ gateway/AI $\rightarrow$ màn hình vận hành $\rightarrow$ nút Reset xử lý sự cố).
> * Nêu rõ từng **chức năng (Functional)** & phi chức năng (**Non-Functional**), đồng thời **giải thích lý do tại sao đề xuất sử dụng các chức năng đó** (VD: tại sao cần bảng AI Feature Extraction Inspector hiển thị Z-Score, tại sao cần CLI Fault Injection để test an toàn, tại sao cần trang Emergency Interlock tách riêng).

---

### Chapter 4: System Design and Architecture
*(Lưu ý sửa lỗi đánh số từ khung gốc để không bị trùng hai mục `4.2`)*:
* `4.1 System Overview and Architecture` **(BẮT BUỘC)**
* `4.2 Data Models and Database Design` **(BẮT BUỘC)**
* `4.3 Module and Component Design`
* `4.4 User Interface and User Experience Design`
* `4.5 Security and Performance Design`

> [!IMPORTANT]
> **Ghi chú bắt buộc cho Chapter 4:**
> * **`4.1` và `4.2` bắt buộc phải có.**
> * `4.1` dùng sơ đồ kiến trúc chuẩn ISO 5807 tại [system_architecture_v2.png](file:///D:/IOT/iot-motor-monitoring/docs/images/system_architecture_v2.png), phân tích 3 vùng (Edge Layer, Backend & AI Engine, Control Room) và luồng truyền/nhận hai chiều.
> * `4.2` trình bày schema cơ sở dữ liệu Prisma ([schema.prisma](file:///D:/IOT/iot-motor-monitoring/backend/prisma/schema.prisma): `Device`, `SensorReading`, `Alert`, `SecurityEvent`) và cấu trúc gói tin `SensorPacket` + JSON `PredictResponse` của AI.

---

### Chapter 5: Implementation and Evaluation
*Các tiểu mục:*
* `5.1 Deployment Environment`
* `5.2 Implemented Modules and Code Structure`
* `5.3 Performance Testing and Evaluation`
* `5.4 User Testing and Feedback`

> [!IMPORTANT]
> **Ghi chú bắt buộc cho Chapter 5:**
> * **Bắt buộc cắt, chụp ảnh thực tế sản phẩm đang chạy** (Dashboard SCADA bình thường, Bảng AI Feature Extraction Inspector với Z-Score & Dual-Model State, Tab Alert History, Màn Đỏ Khẩn Cấp Emergency Interlock, kết quả chạy CLI `inject_fault.py`).
> * **Chỉ trích dẫn các đoạn Key Code cốt lõi** (hoặc đẩy vào Phụ lục A), **không đưa toàn bộ source code dài dòng** vào thân chương 5.
> * Trình bày kết quả Benchmark định lượng trên tập kiểm thử CWRU ([BENCHMARK_REPORT.md](file:///D:/IOT/iot-motor-monitoring/docs/benchmark/BENCHMARK_REPORT.md), [model_comparison.png](file:///D:/IOT/iot-motor-monitoring/docs/benchmark/model_comparison.png), [confusion_matrices.png](file:///D:/IOT/iot-motor-monitoring/docs/benchmark/confusion_matrices.png)) và kiểm thử độ trễ suy luận thực tế ($< 10\text{ ms}$ trên chu kỳ $500\text{ ms}$).

---

### Chapter 6: Discussion *(BẮT BUỘC PHẢI CÓ)*
*Các tiểu mục:*
* `6.1 Feasibility for Real-World Deployment / Limitations`
* `6.2 Technical Improvements`
* `6.3 Risks in Industrial Deployment`
* `6.4 Comparison with Market Solutions`
* `6.5 Limitations`

> [!IMPORTANT]
> **Ghi chú bắt buộc cho Chapter 6:**
> * Chương này **bắt buộc phải có** để đánh giá khách quan sản phẩm.
> * Phân tích **tính khả thi & hạn chế thực tế:** Bộ dữ liệu CWRU chỉ đo rung gốc trên 3 file (nhiệt độ/dòng điện tổng hợp theo tương quan vật lý); tần số gửi telemetry 2 Hz cần tầng biên phần cứng lấy mẫu $1.000+\text{ Hz}$ khi triển khai thật; nhãn `Synchronous: 1500 RPM` vs chuẩn CWRU `1797 RPM`.
> * Phân tích **rủi ro triển khai công nghiệp (`6.3`):** Rủi ro mất mạng / treo Backend khiến Web/AI không tự ngắt được máy thật (cần giữ Relay/Contactor/Safety PLC phần cứng độc lập); rủi ro cơ chế fallback của Simulator khi AI Engine offline; rủi ro bảo mật kênh WebSocket chưa xác thực token.
> * **So sánh với giải pháp thị trường & nghiên cứu (`6.4`):** Đối chiếu với các hệ thống SCADA công nghiệp (Siemens/Schneider/AWS IoT SiteWise) và bài báo ESREL 2023 (*Chevtchenko et al.* — đồ án vượt trội hơn ở vòng điều khiển khép kín 2 chiều, Dual-Tier AI có Deep Learning LSTM và giao diện SCADA/AI Inspector, nhưng hiện dùng mô phỏng thay vì cảm biến ESP32 thật).

---

### Chapter 7: Conclusion and Future Work
*Các tiểu mục:*
* `7.1 Summary of Results`
* `7.2 Contributions`
* `7.3 Future Development Directions and Commercial Potential`

> [!IMPORTANT]
> **Ghi chú bắt buộc cho Chapter 7:**
> * **Mọi thứ chưa làm được hoặc mới dừng ở thiết kế đều phải đẩy vào mục `7.3 Future Work`**, bao gồm:
>   1. Tích hợp phần cứng thực (ESP32/STM32 lấy mẫu rung $1.000+\text{ Hz}$ tính FFT/RMS tại biên + kết nối PLC/Relay phần cứng độc lập).
>   2. Tính toán **Health Index (%)** & dự đoán tuổi thọ còn lại (**RUL — Remaining Useful Life**).
>   3. Kích hoạt **Multi-Motor Fleet Switcher** (chọn giám sát 3+ động cơ từ DB `Device`).
>   4. Triển khai **AI-Powered WAF & OT Security** (Isolation Forest + TF-IDF/Logistic Regression ghi log bảng `SecurityEvent`, xác thực JWT/Device Key cho WebSocket).
>   5. Đánh giá Benchmark tách riêng từng loại lỗi (`inner_race`, `outer_race`, `spike`, `drift`, `jam`, `flatline`) và đóng gói Docker Compose / PostgreSQL.

---

### Appendices (`A` – `D`)
* **Appendix A: Source Code** — Cấu trúc thư mục và trích lọc các đoạn mã nguồn trọng tâm (không dump toàn bộ `node_modules` hay code boilerplate).
* **Appendix B: API Documentation** — Mô tả các endpoint REST (`Fastify` cổng `3001`, `FastAPI` cổng `8000`) và các sự kiện `Socket.IO` (`/ws`).
* **Appendix C: Dataset and Test Cases** — Thông tin tập CWRU (`normal.mat`, `inner_race_fault.mat`, `outer_race_fault.mat`, `cwru_full_dataset.csv`), thông số `StandardScaler` và kịch bản kiểm thử (`inject_fault.py` + end-to-end verification).
* **Appendix D: Project Management / Schedule** — Kế hoạch tiến độ thực hiện đồ án theo các mốc tuần.
