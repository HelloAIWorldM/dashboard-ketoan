# Aqua · Đối soát bán hàng

Dashboard HTML tĩnh cho kế toán. Mở public/index.html trong Chrome hoặc Edge. Khi triển khai Vercel, dùng thư mục đầu ra public, không cần máy chủ dữ liệu.

## Sử dụng

1. Mở trang để xem 1.000 hóa đơn mẫu. Chọn tháng, chi nhánh hoặc kênh để lọc. Tìm mã chỉ lọc bảng chi tiết.
2. Tải CSV mẫu. Giữ tiêu đề Mã hóa đơn, Ngày, Chi nhánh, Nhóm hàng, Thanh toán, Số lượng, Đơn giá, Thuế. Dùng ngày YYYY-MM-DD, số lượng nguyên dương, đơn giá và số tiền thuế không tách hàng nghìn. Mỗi mã chỉ dùng một lần. Đặt tên kênh tiền mặt là “Tiền mặt”.
3. Nhập tệp .xlsx (trang HoaDon hoặc trang đầu) hoặc CSV UTF-8. Với Google Sheets, sao chép vùng A1:H đến dòng cuối có dữ liệu rồi chọn Dán bảng. Nhập và dán thay thế toàn bộ bảng. Thêm một dòng bằng + Hóa đơn.
4. Xuất Excel lưu toàn bộ tám cột. Xuất CSV đã lọc lưu các kết quả gồm cả điều kiện tìm kiếm. Sau khi sửa trong Sheets hoặc Excel, nhập lại để xem thay đổi.

Dữ liệu nhập được xử lý trong trình duyệt, mất khi tải lại hoặc đóng trang. Không có đồng bộ trực tiếp với Google Drive. Không đưa dữ liệu riêng vào kho mã công khai.

## Đối chiếu

Tổng mẫu 322.966,7490. Thêm 2 sản phẩm giá 100, thuế 10 sẽ được 1.001 hóa đơn với tổng 323.176,7490. Hiển thị làm tròn hai chữ số.

Dữ liệu mẫu chuẩn hóa từ [Supermarket Sales của faresashraf1001](https://www.kaggle.com/datasets/faresashraf1001/supermarket-sales). Thư viện đọc tệp [SheetJS CE](https://sheetjs.com/) có giấy phép kèm theo trong public.
