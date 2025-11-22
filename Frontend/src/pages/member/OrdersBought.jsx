// src/pages/OrdersBought.jsx
import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Card,
  Tag,
  Typography,
  Space,
  Input,
  Button,
  Tooltip,
  Skeleton,
  message,
  Spin,
  Row,
  Col,
  Statistic,
  Empty, // Import Empty component
  Flex, // Import Flex for modern layout
  Pagination, // Import Pagination
  Modal, // Import Modal
} from "antd";
import {
  ReloadOutlined,
  SearchOutlined,
  ShoppingCartOutlined,
  DollarOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  UserOutlined,
  InboxOutlined,
  CalendarOutlined,
  EyeOutlined,
  InfoCircleOutlined,
} from "@ant-design/icons";
import memberService from "../../services/memberService";

const { Title, Text, Paragraph } = Typography;

// Chuẩn hoá LocalDateTime -> Date hợp lệ (trim micro/nanoseconds xuống mili-giây)
const parseIsoLocal = (iso) => {
  if (!iso) return null;
  const fixed = iso.replace(/(\.\d{3})\d+/, "$1");
  const d = new Date(fixed);
  return isNaN(d) ? null : d;
};

const fmtVND = (n) =>
  new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(Number(n || 0));

const fmtDate = (iso) => {
  const d = parseIsoLocal(iso);
  return d ? d.toLocaleString("vi-VN", { hour12: false }) : "—";
};

const STATUS_INFO = {
  PENDING: { color: "gold", text: "Đang chờ" },
  ACCEPTED: { color: "#00A86B", text: "Đã chấp nhận" },
  COMPLETED: { color: "green", text: "Hoàn thành" },
  REJECTED: { color: "red", text: "Bị từ chối" },
  CANCELLED: { color: "default", text: "Đã hủy" },
};

export default function OrdersBought({ user }) {
  const navigate = useNavigate();
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [buyerId, setBuyerId] = useState("");
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState([]);
  const [query, setQuery] = useState("");
  const [pagination, setPagination] = useState({ current: 1, pageSize: 6 });
  const [orderDetailModalVisible, setOrderDetailModalVisible] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);

  // Logic kiểm tra authentication và tải dữ liệu (KHÔNG THAY ĐỔI)
  useEffect(() => {
    const token = localStorage.getItem("token");
    const userData = localStorage.getItem("userData");

    if (!token || !userData) {
      const timer = setTimeout(() => {
        const checkToken = localStorage.getItem("token");
        const checkUserData = localStorage.getItem("userData");
        if (!checkToken || !checkUserData) {
          navigate("/login");
        } else {
          setIsCheckingAuth(false);
        }
      }, 1000);
      return () => clearTimeout(timer);
    }

    setIsCheckingAuth(false);

    const getUserId = () => {
      if (user?.id) return user.id;
      if (user?.user?.id) return user.user.id;
      if (user?.userId) return user.userId;
      try {
        const parsed = JSON.parse(userData);
        return parsed?.id || parsed?.user?.id || parsed?.userId;
      } catch {
        return null;
      }
    };

    const userId = getUserId();
    if (userId) {
      setBuyerId(String(userId));
      load(userId);
    }
  }, [user, navigate]);

  const load = async (id) => {
    if (!id) {
      message.warning("Không thể xác định user ID. Vui lòng đăng nhập lại.");
      return;
    }
    try {
      setLoading(true);
      const numericId = typeof id === "string" ? parseInt(id, 10) : id;
      const res = await memberService.getBoughtOrders(numericId);
      if (!res.success) {
        message.error(res.message || "Không tải được danh sách đơn hàng");
        setRows([]);
        return;
      }
      // Sắp xếp đơn hàng mới nhất lên đầu
      const sortedData = (Array.isArray(res.data) ? res.data : []).sort(
        (a, b) =>
          (parseIsoLocal(b.createdAt)?.getTime() || 0) -
          (parseIsoLocal(a.createdAt)?.getTime() || 0)
      );
      setRows(sortedData);
    } catch (e) {
      console.error(e);
      message.error("Không tải được danh sách đơn hàng");
    } finally {
      setLoading(false);
    }
  };

  // Logic filter và tính toán thống kê
  const filtered = useMemo(() => {
    const q = (query || "").trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      String(r.productName ?? "")
        .toLowerCase()
        .includes(q)
    );
  }, [rows, query]);

  const stats = useMemo(() => {
    const totalValue = rows.reduce(
      (acc, r) => acc + Number(r.offeredPrice || 0),
      0
    );

    const completed = rows.filter((r) => r.status === "COMPLETED").length;
    const pending = rows.filter((r) => r.status === "PENDING").length;
    return { totalValue, completed, pending, totalOrders: rows.length };
  }, [rows]);

  // Dữ liệu cho trang hiện tại
  const paginatedData = useMemo(() => {
    const startIndex = (pagination.current - 1) * pagination.pageSize;
    return filtered.slice(startIndex, startIndex + pagination.pageSize);
  }, [filtered, pagination]);

  if (isCheckingAuth) {
    return (
      <Flex justify="center" align="center" style={{ minHeight: "100vh" }}>
        <Spin size="large" tip="Đang kiểm tra quyền truy cập..." />
      </Flex>
    );
  }

  // Hàm mở modal chi tiết đơn hàng
  const handleViewOrderDetail = (order) => {
    setSelectedOrder(order);
    setOrderDetailModalVisible(true);
  };

  // Giao diện Skeleton cho từng card
  const OrderCardSkeleton = () => (
    <Col xs={24} sm={24} md={12} lg={8}>
      <Card style={{ width: "100%", marginTop: 16 }} bordered>
        <Skeleton active paragraph={{ rows: 4 }} />
      </Card>
    </Col>
  );

  return (
    <div style={{ background: "#f0f2f5", minHeight: "100vh", padding: "24px" }}>
      {/* Header */}
      <Flex justify="space-between" align="center" wrap="wrap" gap="middle">
        <Title level={3} style={{ margin: 0 }}>
          Lịch sử Mua hàng
        </Title>
        <Space wrap>
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder="Tìm theo tên sản phẩm..."
            style={{ width: 250 }}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPagination({ ...pagination, current: 1 }); // Reset về trang 1 khi search
            }}
          />
          <Tooltip title="Tải lại dữ liệu">
            <Button
              type="primary"
              icon={<ReloadOutlined />}
              onClick={() => load(buyerId)}
              loading={loading}
              style={{ backgroundColor: '#00A86B', borderColor: '#00A86B' }}
            >
              Tải lại
            </Button>
          </Tooltip>
        </Space>
      </Flex>

      {/* Stats */}
      <Row gutter={[16, 16]} style={{ marginTop: 24 }}>
        <Col xs={24} sm={12} md={6}>
          <Card bordered={false}>
            <Statistic
              title="Tổng đơn hàng"
              value={stats.totalOrders}
              prefix={<ShoppingCartOutlined />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Card bordered={false}>
            <Statistic
              title="Tổng chi tiêu"
              value={stats.totalValue}
              prefix={<DollarOutlined />}
              formatter={(value) => fmtVND(value).replaceAll(".", ",")}
              valueStyle={{ color: "#00A86B" }}
            />
          </Card>
        </Col>
      </Row>

      {/* Orders List */}
      <div style={{ marginTop: 24 }}>
        {loading ? (
          <Row gutter={[16, 16]}>
            {[...Array(6)].map((_, index) => (
              <OrderCardSkeleton key={index} />
            ))}
          </Row>
        ) : paginatedData.length > 0 ? (
          <>
            <Row gutter={[16, 24]}>
              {paginatedData.map((order) => (
                <Col key={order.id} xs={24} sm={24} md={12} lg={8}>
                  <Card
                    hoverable
                    style={{ width: "100%", height: "100%" }}
                    title={`Đơn hàng #${order.id}`}
                    extra={
                      <Tag
                        color={STATUS_INFO[order.status]?.color ?? "default"}
                      >
                        {STATUS_INFO[order.status]?.text ?? order.status}
                      </Tag>
                    }
                  >
                    <Space direction="vertical" style={{ width: "100%" }}>
                      <Paragraph strong style={{ marginBottom: 4 }}>
                        {order.productName || "Sản phẩm không tên"}
                      </Paragraph>

                      <Text type="secondary">
                        <UserOutlined style={{ marginRight: 8 }} />
                        Người bán: {order.sellerName || "—"}
                      </Text>

                      <Text type="secondary">
                        <CalendarOutlined style={{ marginRight: 8 }} />
                        Ngày tạo: {fmtDate(order.createdAt)}
                      </Text>

                      <Flex
                        justify="space-between"
                        align="center"
                        style={{
                          marginTop: 16,
                          paddingTop: 16,
                          borderTop: "1px solid #f0f0f0",
                        }}
                      >
                        <Text>Giá</Text>
                        <Title
                          level={4}
                          style={{ margin: 0, color: "#00A86B" }}
                        >
                          {fmtVND(order.offeredPrice).replaceAll(".", ",")}
                        </Title>
                      </Flex>

                      <Button
                        type="primary"
                        icon={<EyeOutlined />}
                        onClick={() => handleViewOrderDetail(order)}
                        style={{ 
                          width: "100%", 
                          marginTop: 12,
                          backgroundColor: '#00A86B',
                          borderColor: '#00A86B'
                        }}
                      >
                        Xem chi tiết
                      </Button>
                    </Space>
                  </Card>
                </Col>
              ))}
            </Row>
            <Flex justify="center" style={{ marginTop: 24 }}>
              <Pagination
                {...pagination}
                total={filtered.length}
                showSizeChanger
                onChange={(page, pageSize) =>
                  setPagination({ current: page, pageSize })
                }
                pageSizeOptions={["6", "12", "18", "24"]}
                showTotal={(total, range) =>
                  `${range[0]}-${range[1]} của ${total} đơn hàng`
                }
              />
            </Flex>
          </>
        ) : (
          <Card>
            <Empty
              image={<InboxOutlined style={{ fontSize: 64, color: "#ccc" }} />}
              description={
                query
                  ? "Không tìm thấy đơn hàng nào khớp với tìm kiếm của bạn."
                  : "Bạn chưa có đơn hàng nào."
              }
            />
          </Card>
        )}
      </div>

      {/* Order Detail Modal */}
      <Modal
        title={
          <Space>
            <InfoCircleOutlined />
            <span>Chi tiết đơn hàng #{selectedOrder?.id}</span>
          </Space>
        }
        open={orderDetailModalVisible}
        onCancel={() => {
          setOrderDetailModalVisible(false);
          setSelectedOrder(null);
        }}
        footer={[
          <Button
            key="close"
            type="primary"
            onClick={() => {
              setOrderDetailModalVisible(false);
              setSelectedOrder(null);
            }}
            style={{ backgroundColor: '#00A86B', borderColor: '#00A86B' }}
          >
            Đóng
          </Button>,
        ]}
        width={700}
      >
        {selectedOrder && (
          <div style={{ padding: "8px 0" }}>
            <Space direction="vertical" size="large" style={{ width: "100%" }}>
              {/* Thông tin đơn hàng */}
              <Card
                size="small"
                title={
                  <Space>
                    <ShoppingCartOutlined />
                    <span>Thông tin đơn hàng</span>
                  </Space>
                }
              >
                <Row gutter={[16, 16]}>
                  <Col span={12}>
                    <Text type="secondary">Mã đơn hàng:</Text>
                    <div>
                      <Text strong>#{selectedOrder.id}</Text>
                    </div>
                  </Col>
                  <Col span={12}>
                    <Text type="secondary">Trạng thái:</Text>
                    <div>
                      <Tag
                        color={
                          STATUS_INFO[selectedOrder.status]?.color ?? "default"
                        }
                      >
                        {STATUS_INFO[selectedOrder.status]?.text ??
                          selectedOrder.status}
                      </Tag>
                    </div>
                  </Col>
                  <Col span={12}>
                    <Text type="secondary">Ngày tạo:</Text>
                    <div>
                      <Text>{fmtDate(selectedOrder.createdAt)}</Text>
                    </div>
                  </Col>
                  {selectedOrder.updatedAt && (
                    <Col span={12}>
                      <Text type="secondary">Ngày cập nhật:</Text>
                      <div>
                        <Text>{fmtDate(selectedOrder.updatedAt)}</Text>
                      </div>
                    </Col>
                  )}
                  {selectedOrder.respondedAt && (
                    <Col span={12}>
                      <Text type="secondary">Ngày phản hồi:</Text>
                      <div>
                        <Text>{fmtDate(selectedOrder.respondedAt)}</Text>
                      </div>
                    </Col>
                  )}
                </Row>
              </Card>

              {/* Thông tin sản phẩm */}
              <Card
                size="small"
                title={
                  <Space>
                    <ShoppingCartOutlined />
                    <span>Sản phẩm</span>
                  </Space>
                }
              >
                <Row gutter={[16, 16]}>
                  <Col span={24}>
                    <Text type="secondary">Tên sản phẩm:</Text>
                    <div>
                      <Text strong style={{ fontSize: "16px" }}>
                        {selectedOrder.productName || "Không có tên"}
                      </Text>
                    </div>
                  </Col>
                  <Col span={12}>
                    <Text type="secondary">Mã sản phẩm:</Text>
                    <div>
                      <Text>#{selectedOrder.productId}</Text>
                    </div>
                  </Col>
                  <Col span={12}>
                    <Text type="secondary">Giá đã thỏa thuận:</Text>
                    <div>
                      <Title
                        level={4}
                        style={{ margin: 0, color: "#00A86B" }}
                      >
                        {fmtVND(selectedOrder.offeredPrice).replaceAll(
                          ".",
                          ","
                        )}
                      </Title>
                    </div>
                  </Col>
                </Row>
              </Card>

              {/* Thông tin người bán */}
              <Card
                size="small"
                title={
                  <Space>
                    <UserOutlined />
                    <span>Người bán</span>
                  </Space>
                }
              >
                <Row gutter={[16, 16]}>
                  <Col span={12}>
                    <Text type="secondary">Tên người bán:</Text>
                    <div>
                      <Text strong>{selectedOrder.sellerName || "—"}</Text>
                    </div>
                  </Col>
                  <Col span={12}>
                    <Text type="secondary">Mã người bán:</Text>
                    <div>
                      <Text>#{selectedOrder.sellerId}</Text>
                    </div>
                  </Col>
                </Row>
              </Card>

              {/* Thông tin người mua */}
              <Card
                size="small"
                title={
                  <Space>
                    <UserOutlined />
                    <span>Người mua</span>
                  </Space>
                }
              >
                <Row gutter={[16, 16]}>
                  <Col span={12}>
                    <Text type="secondary">Tên người mua:</Text>
                    <div>
                      <Text strong>{selectedOrder.buyerName || "—"}</Text>
                    </div>
                  </Col>
                  <Col span={12}>
                    <Text type="secondary">Mã người mua:</Text>
                    <div>
                      <Text>#{selectedOrder.buyerId}</Text>
                    </div>
                  </Col>
                </Row>
              </Card>
            </Space>
          </div>
        )}
      </Modal>
    </div>
  );
}
