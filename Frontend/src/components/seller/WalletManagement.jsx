// src/components/seller/WalletManagement.jsx
import React, { useState, useEffect } from "react";
import {
  Card,
  Button,
  Table,
  Tag,
  Space,
  Statistic,
  Row,
  Col,
  Spin,
  message,
  Modal,
  Input,
  Select,
  Typography,
  Divider,
} from "antd";
import {
  WalletOutlined,
  PlusOutlined,
  HistoryOutlined,
  DollarOutlined,
  ShoppingCartOutlined,
  ReloadOutlined,
} from "@ant-design/icons";
import { paymentService } from "../../services/paymentService";

const { Title, Text } = Typography;
const { Option } = Select;

const WalletManagement = ({ user }) => {
  const [walletTransactions, setWalletTransactions] = useState([]);
  const [packageHistory, setPackageHistory] = useState([]);
  const [currentPackage, setCurrentPackage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [rechargeModalVisible, setRechargeModalVisible] = useState(false);
  const [rechargeAmount, setRechargeAmount] = useState(100000);
  const [customAmount, setCustomAmount] = useState("");
  const [useCustomAmount, setUseCustomAmount] = useState(false);
  const [walletBalance, setWalletBalance] = useState(0);

  const rechargeAmounts = [
    { value: 50000, label: "50,000 VND" },
    { value: 100000, label: "100,000 VND" },
    { value: 200000, label: "200,000 VND" },
    { value: 500000, label: "500,000 VND" },
    { value: 1000000, label: "1,000,000 VND" },
    { value: 2000000, label: "2,000,000 VND" },
    { value: 5000000, label: "5,000,000 VND" },
  ];

  useEffect(() => {
    fetchWalletData();
    // Nếu vừa thanh toán xong, refresh dữ liệu
    if (sessionStorage.getItem("wallet.reload") === "1") {
      sessionStorage.removeItem("wallet.reload");
      // Delay một chút để đảm bảo backend đã cập nhật xong
      setTimeout(() => {
        fetchWalletData();
        message.success("Ví đã được cập nhật sau thanh toán");
      }, 1500);
    }

    // Listen for wallet.reload event từ PaymentReturnPage
    const handleWalletReload = () => {
      setTimeout(() => {
        fetchWalletData();
        message.success("Ví đã được cập nhật sau thanh toán");
      }, 1500);
    };

    window.addEventListener("wallet.reload", handleWalletReload);

    return () => {
      window.removeEventListener("wallet.reload", handleWalletReload);
    };
  }, []);

  const fetchWalletData = async () => {
    try {
      setLoading(true);
      const [walletRes, packageRes, currentRes] = await Promise.all([
        paymentService.getWalletTransactions(),
        paymentService.getPackageHistory(),
        paymentService.getCurrentPackage().catch(() => ({ data: null })),
      ]);

      setWalletTransactions(walletRes.data || []);
      
      // Tính số dư ví từ transactions
      const balance = calculateWalletBalance(walletRes.data || []);
      setWalletBalance(balance);
      
      // Map dữ liệu package history và sắp xếp theo thời gian (mới nhất trước)
      let packages = (packageRes.data || []).map((pkg, index) => ({
        ...pkg,
        // Đảm bảo có key unique cho table
        key: pkg.id || `package-${index}-${pkg.startTime || Date.now()}`,
        id: pkg.id || `package-${index}-${pkg.startTime || Date.now()}`,
      }));
      
      // Sắp xếp theo startTime (mới nhất trước) hoặc endTime nếu không có startTime
      packages.sort((a, b) => {
        const timeA = a.startTime ? new Date(a.startTime).getTime() : (a.endTime ? new Date(a.endTime).getTime() : 0);
        const timeB = b.startTime ? new Date(b.startTime).getTime() : (b.endTime ? new Date(b.endTime).getTime() : 0);
        return timeB - timeA; // Descending order (newest first)
      });
      
      // Đánh dấu gói mới nhất (đầu tiên sau khi sắp xếp)
      if (packages.length > 0) {
        packages[0].isLatest = true;
      }
      
      setPackageHistory(packages);
      setCurrentPackage(currentRes.data);
    } catch (error) {
      console.error("Error fetching wallet data:", error);
      message.error("Không thể tải dữ liệu ví. Vui lòng thử lại!");
    } finally {
      setLoading(false);
    }
  };

  // Tính số dư ví từ transactions
  const calculateWalletBalance = (transactions) => {
    if (!transactions || transactions.length === 0) return 0;
    
    // Lấy balanceAfter của transaction COMPLETED cuối cùng (chính xác nhất)
    const completedTx = transactions
      .filter(tx => {
        const status = (tx?.status || "").toUpperCase();
        return status === "COMPLETED";
      })
      .sort((a, b) => {
        const dateA = new Date(a?.completedAt || a?.createdAt || 0);
        const dateB = new Date(b?.completedAt || b?.createdAt || 0);
        return dateB - dateA;
      });
    
    if (completedTx.length > 0 && completedTx[0]?.balanceAfter != null) {
      return Number(completedTx[0].balanceAfter);
    }
    
    // Nếu không có balanceAfter, tính từ các transaction COMPLETED
    const balance = transactions.reduce((sum, tx) => {
      const status = (tx?.status || "").toUpperCase();
      if (status === "COMPLETED") {
        const type = ((tx?.typeWalletTraction || tx?.type || "") + "").toUpperCase();
        const amount = Number(tx?.amount || 0);
        
        // Nạp tiền, hoàn tiền → cộng vào
        if (
          type === "RECHARGE" ||
          type.includes("RECHARGE") ||
          type.includes("REFUND") ||
          type.includes("DEPOSIT") ||
          type.includes("NẠP")
        ) {
          return sum + amount;
        }
        // Chi tiêu → trừ đi
        if (
          type === "PAYMENT_PACKAGE" ||
          type === "PAYMENT_PRODUCT" ||
          type === "WITHDRAWAL" ||
          type.includes("BUY") ||
          type.includes("PAYMENT") ||
          type.includes("WITHDRAWAL") ||
          type.includes("MUA") ||
          type.includes("RÚT")
        ) {
          return sum - amount;
        }
      }
      return sum;
    }, 0);
    
    return balance > 0 ? balance : 0;
  };

  const handleRecharge = async () => {
    const token = localStorage.getItem("token");
    if (!token) {
      message.error("Bạn cần đăng nhập để nạp tiền.");
      // Nếu đang ở trang staff có bảo vệ, chuyển hướng
      try {
        if (location.pathname.startsWith("/staff")) {
          location.replace("/login");
        }
      } catch (e) {
        console.warn("Redirect to login failed:", e);
      }
      return;
    }

    // Lấy userId từ props hoặc localStorage
    let userId = user?.id;
    if (!userId) {
      try {
        const raw = localStorage.getItem("userData");
        if (raw) {
          const parsed = JSON.parse(raw);
          userId = parsed?.id || parsed?.user?.id || parsed?.userId;
        }
      } catch (e) {
        console.warn("Parse userData failed:", e);
      }
    }
    if (!userId) {
      message.error("Không tìm thấy thông tin người dùng!");
      return;
    }

    // Xác định số tiền nạp
    const amountToRecharge = useCustomAmount && customAmount 
      ? parseFloat(customAmount.replace(/[^\d]/g, '')) 
      : rechargeAmount;
    
    if (!amountToRecharge || amountToRecharge <= 0) {
      message.error("Vui lòng nhập số tiền hợp lệ!");
      return;
    }
    
    if (amountToRecharge < 10000) {
      message.error("Số tiền nạp tối thiểu là 10,000 VND!");
      return;
    }

    try {
      // Đơn giản hóa payload - chỉ gửi các thông tin bắt buộc
      const payload = {
        userId,
        amount: amountToRecharge,
        vnp_OrderInfo: `Nạp tiền vào ví - ${new Date().toLocaleString('vi-VN')}`,
        ordertype: "recharge",
        // Các trường tùy chọn - có thể để backend xử lý mặc định
        language: "vn",
      };

      const response = await paymentService.rechargeWallet(payload);

      // Hỗ trợ nhiều format phản hồi từ BE
      const paymentUrl =
        response?.paymentUrl ||
        response?.data?.paymentUrl ||
        response?.data?.data; // theo ảnh: { code:1000, data:{ code:'00', message:'success', data:'<url>' } }

      if (
        response?.code === 1000 &&
        response?.data?.code === "00" &&
        paymentUrl
      ) {
        // Chuyển hẳn sang trang thanh toán VNPay
        setRechargeModalVisible(false);
        message.success("Đang chuyển đến trang thanh toán VNPay...");

        // Redirect trực tiếp sang trang ngân hàng
        window.location.href = paymentUrl;
      } else {
        message.error("Không thể tạo link thanh toán. Vui lòng thử lại!");
      }
    } catch (error) {
      // Xử lý lỗi cụ thể cho từng trường hợp
      if (error?.code === "WALLET_NOT_EXIST") {
        // Lỗi ví chưa tồn tại - hiển thị message rõ ràng, không log console
        message.error({
          content:
            error.message ||
            "Ví của bạn chưa được khởi tạo. Vui lòng liên hệ quản trị viên để được hỗ trợ.",
          duration: 6,
        });
      } else {
        // Các lỗi khác - log để debug
        console.error("Error recharging wallet:", error);
        const errorMessage =
          error?.response?.data?.data?.message ||
          error?.response?.data?.message ||
          error?.message ||
          "Có lỗi xảy ra khi nạp tiền. Vui lòng thử lại!";
        message.error(errorMessage);
      }
    }
  };

  const formatPrice = (price) => {
    return new Intl.NumberFormat("vi-VN", {
      style: "currency",
      currency: "VND",
    }).format(price);
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleString("vi-VN");
  };

  const getTransactionTypeColor = (type) => {
    switch (type?.toLowerCase()) {
      case "recharge":
      case "nạp tiền":
        return "green";
      case "buy":
      case "mua gói":
        return "blue";
      case "refund":
      case "hoàn tiền":
        return "orange";
      default:
        return "default";
    }
  };

  const getTransactionIcon = (type) => {
    switch (type?.toLowerCase()) {
      case "recharge":
      case "nạp tiền":
        return <PlusOutlined />;
      case "buy":
      case "mua gói":
        return <ShoppingCartOutlined />;
      case "refund":
      case "hoàn tiền":
        return <ReloadOutlined />;
      default:
        return <DollarOutlined />;
    }
  };

  // Columns cho bảng lịch sử ví
  const walletColumns = [
    {
      title: "Loại giao dịch",
      dataIndex: "type",
      key: "type",
      render: (type) => (
        <Tag
          color={getTransactionTypeColor(type)}
          icon={getTransactionIcon(type)}
        >
          {type}
        </Tag>
      ),
    },
    {
      title: "Số tiền",
      dataIndex: "amount",
      key: "amount",
      render: (amount, record) => {
        // Kiểm tra cả type và typeWalletTraction, xử lý cả uppercase và lowercase
        const type = (
          (record.typeWalletTraction || record.type || "") + ""
        ).toLowerCase();
        const isRecharge =
          type === "recharge" ||
          type.includes("recharge") ||
          type.includes("nạp") ||
          type.includes("deposit") ||
          type.includes("refund");

        // Recharge → màu xanh lá (+), Payment → màu xanh dương (-)
        const color = isRecharge ? "#52c41a" : "#1890ff";
        const sign = isRecharge ? "+" : "-";

        return (
          <Text
            style={{
              color: color,
              fontWeight: "bold",
            }}
          >
            {sign}
            {formatPrice(amount)}
          </Text>
        );
      },
    },
    {
      title: "Mô tả",
      dataIndex: "description",
      key: "description",
    },
    {
      title: "Thời gian",
      dataIndex: "createdAt",
      key: "createdAt",
      render: (date) => formatDate(date),
    },
  ];

  // Helper function để tính duration từ startTime và endTime
  const calculateDuration = (startTime, endTime) => {
    if (!startTime || !endTime) return null;
    try {
      const start = new Date(startTime);
      const end = new Date(endTime);
      const diffTime = Math.abs(end - start);
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      return diffDays;
    } catch (error) {
      return null;
    }
  };

  // Columns cho bảng lịch sử mua gói
  const packageColumns = [
    {
      title: "Tên gói",
      dataIndex: "name",
      key: "name",
      render: (name, record) => (
        <Text strong>{name || record.packageName || "—"}</Text>
      ),
    },
    {
      title: "Mô tả",
      dataIndex: "description",
      key: "description",
      render: (description) => (
        <Text type="secondary" style={{ fontSize: "12px" }}>
          {description || "—"}
        </Text>
      ),
    },
    {
      title: "Giá",
      dataIndex: "price",
      key: "price",
      render: (price) => (
        <Text style={{ color: "#1890ff", fontWeight: "bold" }}>
          {formatPrice(price || 0)}
        </Text>
      ),
    },
    {
      title: "Thời hạn",
      dataIndex: "duration",
      key: "duration",
      render: (duration, record) => {
        // Nếu duration null, tính từ startTime và endTime
        if (duration === null || duration === undefined) {
          const calculated = calculateDuration(record.startTime, record.endTime);
          if (calculated) {
            return <Text>{calculated} ngày</Text>;
          }
          return <Text type="secondary">—</Text>;
        }
        return <Text>{duration} ngày</Text>;
      },
    },
    {
      title: "Ngày bắt đầu",
      dataIndex: "startTime",
      key: "startTime",
      render: (date) => (date ? formatDate(date) : "—"),
    },
    {
      title: "Ngày kết thúc",
      dataIndex: "endTime",
      key: "endTime",
      render: (date) => (date ? formatDate(date) : "—"),
    },
    {
      title: "Trạng thái",
      dataIndex: "active",
      key: "active",
      render: (active, record) => {
        const now = new Date();
        
        // Kiểm tra nếu thiếu thông tin thời gian
        if (!record.endTime) {
          return <Tag color="default">Không xác định</Tag>;
        }
        
        // Parse thời gian
        let startTime = null;
        let endTime = null;
        
        try {
          if (record.startTime) {
            startTime = new Date(record.startTime);
            if (isNaN(startTime.getTime())) {
              startTime = null;
            }
          }
          
          endTime = new Date(record.endTime);
          if (isNaN(endTime.getTime())) {
            return <Tag color="default">Dữ liệu không hợp lệ</Tag>;
          }
        } catch (error) {
          return <Tag color="default">Dữ liệu không hợp lệ</Tag>;
        }
        
        // CHỈ gói mới nhất (isLatest = true) mới có thể hiển thị "Đang sử dụng"
        const isLatestPackage = record.isLatest === true;
        
        // Logic xác định trạng thái theo thứ tự ưu tiên
        
        // 1. Kiểm tra hết hạn trước (quan trọng nhất)
        if (now > endTime) {
          return <Tag color="red">Hết hạn</Tag>;
        }
        
        // 2. Kiểm tra chưa bắt đầu (nếu có startTime và chưa đến ngày bắt đầu)
        if (startTime && now < startTime) {
          return <Tag color="orange">Chưa bắt đầu</Tag>;
        }
        
        // 3. Kiểm tra đang sử dụng - CHỈ áp dụng cho gói mới nhất
        if (isLatestPackage && startTime && now >= startTime && now <= endTime) {
          return <Tag color="green">Đang sử dụng</Tag>;
        }
        
        // 4. Nếu là gói mới nhất nhưng không có startTime và chưa hết hạn
        if (isLatestPackage && !startTime && endTime && now <= endTime) {
          return <Tag color="green">Đang sử dụng</Tag>;
        }
        
        // 5. Các gói cũ hơn (không phải gói mới nhất) → "Không dùng"
        if (!isLatestPackage) {
          return <Tag color="default">Không dùng</Tag>;
        }
        
        // 6. Trường hợp còn lại
        return <Tag color="default">Không xác định</Tag>;
      },
    },
  ];

  if (loading) {
    return (
      <div style={{ textAlign: "center", padding: "50px" }}>
        <Spin size="large" />
        <p>Đang tải thông tin ví...</p>
      </div>
    );
  }

  return (
    <div style={{ padding: "24px" }}>
      <div style={{ marginBottom: "24px" }}>
        <Title level={2} style={{ margin: 0 }}>
          <WalletOutlined style={{ marginRight: "8px", color: "#1890ff" }} />
          Quản Lý Ví
        </Title>
        <Text type="secondary">Quản lý số dư và lịch sử giao dịch của bạn</Text>
      </div>

      {/* Wallet Balance Card */}
      <Card
        style={{
          marginBottom: "24px",
          background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
          color: "white",
        }}
      >
        <Row gutter={16} align="middle">
          <Col span={12}>
            <div>
              <Text style={{ color: "#", fontSize: "14px" }}>
                Số dư hiện tại
              </Text>
              <Title level={2} style={{ color: "white", margin: "8px 0 0 0" }}>
                {formatPrice(walletBalance)}
              </Title>
            </div>
          </Col>
          <Col span={12} style={{ textAlign: "right" }}>
            <Button
              type="primary"
              size="large"
              icon={<PlusOutlined />}
              onClick={() => setRechargeModalVisible(true)}
              style={{
                background: "white",
                color: "#667eea",
                border: "none",
                fontWeight: "600",
              }}
            >
              Nạp tiền
            </Button>
          </Col>
        </Row>
      </Card>

      {/* Current Package Info */}
      {currentPackage && (
        <Card
          style={{
            marginBottom: "24px",
            background: "#00A86B",
            color: "white",
          }}
        >
          <Row gutter={16}>
            <Col span={12}>
              <div>
                <Title level={4} style={{ color: "white", margin: 0 }}>
                  <ShoppingCartOutlined style={{ marginRight: "8px" }} />
                  Gói hiện tại: {currentPackage.name}
                </Title>
                <Text style={{ color: "rgba(255,255,255,0.8)" }}>
                  Còn lại: {currentPackage.postPossible} bài đăng
                </Text>
              </div>
            </Col>
            <Col span={12}>
              <div style={{ textAlign: "right" }}>
                <Text style={{ color: "rgba(255,255,255,0.8)" }}>
                  Hết hạn: {formatDate(currentPackage.endTime)}
                </Text>
              </div>
            </Col>
          </Row>
        </Card>
      )}

      {/* Quick Actions */}
      <Card style={{ marginBottom: "24px" }}>
        <Row gutter={16}>
          <Col span={24}>
            <Button
              size="large"
              icon={<ReloadOutlined />}
              onClick={fetchWalletData}
              style={{ width: "100%", height: "60px", fontSize: "16px" }}
            >
              Làm mới dữ liệu
            </Button>
          </Col>
        </Row>
      </Card>

      {/* Wallet Transactions */}
      <Card
        title={
          <Space>
            <HistoryOutlined />
            Lịch sử giao dịch ví
          </Space>
        }
        style={{ marginBottom: "24px" }}
      >
        <Table
          columns={walletColumns}
          dataSource={walletTransactions}
          rowKey="id"
          pagination={{ pageSize: 10 }}
          locale={{ emptyText: "Chưa có giao dịch nào" }}
        />
      </Card>

      {/* Package History */}
      <Card
        title={
          <Space>
            <ShoppingCartOutlined />
            Lịch sử mua gói
          </Space>
        }
      >
        <Table
          columns={packageColumns}
          dataSource={packageHistory}
          rowKey={(record) => record.id || record.key || `package-${record.startTime}-${record.name}`}
          pagination={{ pageSize: 10 }}
          locale={{ emptyText: "Chưa mua gói nào" }}
        />
      </Card>

      {/* Recharge Modal */}
      <Modal
        title="Nạp tiền vào ví"
        open={rechargeModalVisible}
        onOk={handleRecharge}
        onCancel={() => setRechargeModalVisible(false)}
        okText="Nạp tiền"
        cancelText="Hủy"
        okButtonProps={{ type: "primary" }}
      >
        <div>
          <div style={{ marginBottom: "20px" }}>
            <Text strong style={{ fontSize: "14px", display: "block", marginBottom: "8px" }}>
              Chọn số tiền muốn nạp:
            </Text>
            
            {/* Radio để chọn giữa preset và custom */}
            <div style={{ marginBottom: "12px" }}>
              <input
                type="radio"
                id="preset"
                name="amountType"
                checked={!useCustomAmount}
                onChange={() => {
                  setUseCustomAmount(false);
                  setCustomAmount("");
                }}
                style={{ marginRight: "8px" }}
              />
              <label htmlFor="preset" style={{ marginRight: "20px", cursor: "pointer" }}>
                Chọn mức có sẵn
              </label>
              
              <input
                type="radio"
                id="custom"
                name="amountType"
                checked={useCustomAmount}
                onChange={() => setUseCustomAmount(true)}
                style={{ marginRight: "8px" }}
              />
              <label htmlFor="custom" style={{ cursor: "pointer" }}>
                Nhập số tiền tùy ý
              </label>
            </div>

            {!useCustomAmount ? (
              <Select
                style={{ width: "100%" }}
                value={rechargeAmount}
                onChange={setRechargeAmount}
                size="large"
                placeholder="Chọn số tiền"
              >
                {rechargeAmounts.map((amount) => (
                  <Option key={amount.value} value={amount.value}>
                    {amount.label}
                  </Option>
                ))}
              </Select>
            ) : (
              <Input
                type="number"
                placeholder="Nhập số tiền (tối thiểu 10,000 VND)"
                value={customAmount}
                onChange={(e) => {
                  const value = e.target.value.replace(/[^\d]/g, '');
                  setCustomAmount(value);
                }}
                size="large"
                min={10000}
                style={{ width: "100%" }}
                addonAfter="VND"
              />
            )}
          </div>

          <Divider />

          <div
            style={{
              background: "#f0f9ff",
              padding: "16px",
              borderRadius: "8px",
              marginBottom: "16px",
            }}
          >
            <Row justify="space-between" align="middle">
              <Col>
                <Text strong style={{ fontSize: "16px" }}>
                  Số tiền nạp:
                </Text>
              </Col>
              <Col>
                <Text strong style={{ color: "#1890ff", fontSize: "20px" }}>
                  {formatPrice(useCustomAmount && customAmount 
                    ? parseFloat(customAmount.replace(/[^\d]/g, '')) || 0
                    : rechargeAmount)}
                </Text>
              </Col>
            </Row>
          </div>

          <Text type="secondary" style={{ fontSize: "12px", display: "block", marginTop: "12px" }}>
            <i className="bi bi-info-circle" style={{ marginRight: "4px" }}></i>
            Sau khi xác nhận, bạn sẽ được chuyển đến trang thanh toán VNPay
          </Text>
        </div>
      </Modal>
    </div>
  );
};

export default WalletManagement;
