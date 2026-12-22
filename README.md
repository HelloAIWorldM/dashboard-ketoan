# Dashboard kế toán V2

[Mở ứng dụng](https://dashboard-ketoan.vercel.app/) · [Tải CSV mẫu](https://dashboard-ketoan.vercel.app/HoaDon.csv)

Ứng dụng đối soát bán hàng chạy trong trình duyệt. Khi mở trang, bạn sẽ thấy 1.000 hóa đơn mẫu có tổng thanh toán 322.966,7490. Để thử bộ lọc, chọn tháng 2/2019, Giza và Tiền mặt. Kết quả là 36 hóa đơn, tổng 10.798,20.

## Nhập bảng mới

1. Chọn **Nhập tệp** để đọc Excel (.xlsx, .xls) hoặc CSV/TSV UTF-8. Với Google Sheets, sao chép vùng có tiêu đề, chọn **Dán bảng** và dán bằng Ctrl+V. Cũng có thể tải xuống dưới dạng Excel rồi nhập.
2. Xác nhận trang tính và hàng tiêu đề. Kiểm tra các cột ghép sẵn. Có thể chọn cột khác hoặc bỏ ghép. Cần mã hóa đơn, ngày và ít nhất một trong hai trường đơn giá hoặc tổng tiền. Thiếu số lượng thì dùng 1. Thiếu chi nhánh, nhóm hàng hay thanh toán thì dùng “Chưa rõ”.
3. Chọn cách đọc ngày và số khi được hỏi. Ưu tiên ngày YYYY-MM-DD. Ngày mơ hồ như 01/02/2026 luôn cần chọn rõ thứ tự ngày/tháng/năm hoặc tháng/ngày/năm (hoặc dùng cấu hình đã lưu), dù các dòng khác có gợi ý một định dạng. Chế độ tự nhận diện chỉ đọc ngày ISO, ngày Excel và ngày văn bản không mơ hồ; không tự suy diễn ngày mơ hồ. Với văn bản 100.000, kiểu Việt Nam cho 100 nghìn, kiểu Mỹ cho 100. Số Excel được đọc theo giá trị gốc. Số lượng cần là số nguyên dương. Dùng một loại tiền tệ trong mỗi bảng.
4. Thuế là tiền **từng dòng**. Ô Excel định dạng phần trăm hoặc văn bản 5% được tính theo tỷ lệ. Với giá trị thường, chọn “Thuế suất” cho số 5 hoặc “Tỷ lệ” cho 0,05 nếu muốn áp dụng 5%. Nếu thiếu thuế, chỉ đánh dấu thuế bằng 0 khi phù hợp.
5. Chọn tổng trước hoặc sau thuế. Nếu đã ghép đơn giá và tổng, giá trị phải khớp đến 4 số lẻ. Không ghép tổng cả hóa đơn vào từng mặt hàng. Khi suy ra đơn giá từ tổng, phép chia không biểu diễn chính xác trong 4 số lẻ có thể bị từ chối.
6. Nếu một mã có nhiều mặt hàng, kiểm tra từng dòng rồi bật **Nhiều dòng mỗi hóa đơn**. Cùng mã phải cùng ngày, chi nhánh và kênh. Mỗi dòng được cộng một lần, kể cả các dòng giống hệt nhau. Số hóa đơn tính theo số mã phân biệt.
7. Xem trước tối đa 5 dòng, đối chiếu tổng toàn bảng và sửa các lỗi. **Nhập và thay bảng** thay toàn bộ dữ liệu của phiên. **Lưu cấu hình** lưu lựa chọn theo cấu trúc tiêu đề trong trình duyệt. Dùng **Xóa cấu hình** để bỏ thiết lập đã lưu.

## Lưu dữ liệu

- Chọn **+ Hóa đơn** để thêm mã mới. **Xuất Excel** lưu tất cả dòng đã chuẩn hóa thành 8 cột. **Xuất CSV đã lọc** lưu các dòng phù hợp cả bộ lọc và ô tìm mã.
- Tải lại hoặc đóng trang sẽ mất dữ liệu nhập. Không đồng bộ trực tiếp với Drive. Giữ tệp gốc vì ứng dụng không lưu công thức, cột ngoài phạm vi và định dạng trang tính.
- Ứng dụng không gửi bảng nhập lên máy chủ. Không đưa sổ thực tế vào kho mã. Không hỗ trợ hoàn hàng, số âm hoặc tự quy đổi tiền tệ.

## Chạy và kiểm thử

Mở public/index.html trong Chrome hoặc Edge. Trên Vercel chọn thư mục đầu ra public, không cần chạy lệnh build.

Chạy `node --test tests/date-order.cjs` để kiểm thử riêng việc đọc ngày, không cần trình duyệt.

Kiểm thử giao diện với Node.js 22 trở lên và Chrome đã cài đặt. Chạy npm install --no-save --no-package-lock playwright rồi node tests/import.cjs. Có thể truyền URL sau tên tệp để kiểm tra bản triển khai. Các ca tùy chọn dùng TEST_BOOK, TEST_CSV cho đường dẫn Excel/CSV và TEST_SHEETS cho JSON gồm hai ma trận 10 cột theo mẫu, lần lượt là dữ liệu hiển thị và số gốc. Các tệp bên ngoài không được đưa vào kho.

Dữ liệu minh họa từ [Supermarket Sales của faresashraf1001](https://www.kaggle.com/datasets/faresashraf1001/supermarket-sales). Thư viện [SheetJS CE](https://sheetjs.com/) có giấy phép trong public.

