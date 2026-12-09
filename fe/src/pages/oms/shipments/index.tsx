import {
  ArrowRightOutlined,
  DeleteOutlined,
  EditOutlined,
  HistoryOutlined,
  PlusOutlined,
  PrinterOutlined,
  QrcodeOutlined,
  ReloadOutlined,
  SearchOutlined,
  SyncOutlined,
} from '@ant-design/icons';
import {
  PageContainer,
  type ProColumns,
  ProTable,
} from '@ant-design/pro-components';
import { history, useModel } from '@umijs/max';
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  DatePicker,
  Descriptions,
  Form,
  Input,
  Modal,
  Popconfirm,
  QRCode,
  Row,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import AddressFields, { type AddressValue } from '@/components/AddressFields';
import { getPublicAppBaseUrl } from '@/pages/tms/loading/utils/tracking';
import {
  archiveShipments,
  createShipment,
  createShipmentCharge,
  createShipmentStatusUpdate,
  deleteShipmentStatusUpdate,
  type FreightCharge,
  fetchPackageLabelsPdf,
  fetchShipmentDocumentPdf,
  getApiErrorCode,
  getApiErrorMessage,
  getShipment,
  getShipmentCharges,
  getShipmentStatusUpdates,
  getShipments,
  recordChargePayment,
  resolveAddress,
  restoreShipments,
  type Shipment,
  type ShipmentStatus,
  type ShipmentStatusUpdate,
  updateShipment,
  updateShipmentStatus,
  updateShipmentStatusUpdate,
} from '@/services/ankhanh/api';
import { openDocument } from '@/services/ankhanh/download';
import { normalizeMoneyAmount } from '@/services/ankhanh/money';
import { sortStateFromAntd } from '@/services/ankhanh/table';

type ShipmentForm = {
  sender: { name: string; phone: string; email?: string };
  recipient: { name: string; phone: string; email?: string };
  senderAddress?: AddressValue;
  recipientAddress?: AddressValue;
  originAddress: AddressValue;
  destinationAddress: AddressValue;
  declaredValue: string;
  notes?: string;
};

type CompleteAddress = AddressValue & {
  addressLine: string;
  provinceCode?: string;
  wardCode?: string;
};

type ShipmentStatusUpdateForm = {
  label?: string;
  description?: string | null;
  occurredAt?: Dayjs | null;
};

type ShipmentEditForm = {
  originAddress: string;
  destinationAddress: string;
  declaredValue: string;
  notes?: string | null;
};

const isCompleteAddress = (
  address?: AddressValue,
): address is CompleteAddress =>
  Boolean(
    address?.addressLine?.trim() && (address.international ? address.country?.trim() : address.provinceCode && address.wardCode),
  );

const shipmentStatus: Record<string, { label: string; color: string }> = {
  DRAFT: { label: 'Nháp', color: 'default' },
  CONFIRMED: { label: 'Đã xác nhận', color: 'blue' },
  PICKED_UP: { label: 'Đã lấy hàng', color: 'processing' },
  IN_TRANSIT: { label: 'Đang vận chuyển', color: 'cyan' },
  DELIVERED: { label: 'Đã giao', color: 'green' },
  CANCELLED: { label: 'Đã hủy', color: 'red' },
};

const packageStatus: Record<string, { label: string; color: string }> = {
  CREATED: { label: 'Mới tạo', color: 'blue' },
  RECEIVED: { label: 'Đã tiếp nhận', color: 'cyan' },
  AT_HUB: { label: 'Tại kho', color: 'cyan' },
  IN_TRANSIT: { label: 'Đang vận chuyển', color: 'processing' },
  OUT_FOR_DELIVERY: { label: 'Đang giao', color: 'processing' },
  DELIVERED: { label: 'Đã giao', color: 'green' },
  RETURNED: { label: 'Đã hoàn', color: 'orange' },
  LOST: { label: 'Thất lạc', color: 'red' },
  DAMAGED: { label: 'Hư hỏng', color: 'red' },
  CANCELLED: { label: 'Đã hủy', color: 'default' },
};

const ShipmentsPage: React.FC = () => {
  const { initialState } = useModel('@@initialState');
  const { message } = App.useApp();
  const [form] = Form.useForm<ShipmentForm>();
  const [shipmentEditForm] = Form.useForm<ShipmentEditForm>();
  const [statusForm] = Form.useForm<{ status?: string; note?: string }>();
  const pendingStatus = Form.useWatch('status', statusForm);
  const [shipmentId, setShipmentId] = useState('');
  const [shipment, setShipment] = useState<Shipment>();
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [selectedShipmentIds, setSelectedShipmentIds] = useState<string[]>([]);
  const [archivedShipments, setArchivedShipments] = useState<Shipment[]>([]);
  const [selectedArchivedShipmentIds, setSelectedArchivedShipmentIds] =
    useState<string[]>([]);
  const [archivedShipmentsOpen, setArchivedShipmentsOpen] = useState(false);
  const [archivedShipmentsLoading, setArchivedShipmentsLoading] =
    useState(false);
  const [archiveSaving, setArchiveSaving] = useState(false);
  const [editShipmentTarget, setEditShipmentTarget] = useState<Shipment>();
  const [shipmentEditSaving, setShipmentEditSaving] = useState(false);
  const [listSearch, setListSearch] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [listLoading, setListLoading] = useState(false);
  const [printingShipmentId, setPrintingShipmentId] = useState<string>();
  const [printingShipmentLabels, setPrintingShipmentLabels] = useState(false);
  const [sortState, setSortState] = useState<{
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  }>({ sortBy: 'createdAt', sortOrder: 'desc' });
  const [saving, setSaving] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [qrShipment, setQrShipment] = useState<Shipment>();
  const [statusTarget, setStatusTarget] = useState<Shipment>();
  const [statusSaving, setStatusSaving] = useState(false);
  const [updatesTarget, setUpdatesTarget] = useState<Shipment>();
  const [shipmentStatusUpdates, setShipmentStatusUpdates] = useState<
    ShipmentStatusUpdate[]
  >([]);
  const [statusUpdatesLoading, setStatusUpdatesLoading] = useState(false);
  const [statusUpdateSaving, setStatusUpdateSaving] = useState(false);
  const [deletingStatusUpdateId, setDeletingStatusUpdateId] =
    useState<string>();
  const [editingStatusUpdate, setEditingStatusUpdate] =
    useState<ShipmentStatusUpdate>();
  const [statusUpdateForm] = Form.useForm<ShipmentStatusUpdateForm>();
  const [charges, setCharges] = useState<FreightCharge[]>([]);
  const [chargeCode, setChargeCode] = useState('');
  const [chargeDescription, setChargeDescription] = useState('');
  const [chargeAmount, setChargeAmount] = useState('');
  const [paymentDrafts, setPaymentDrafts] = useState<
    Record<string, { amount: string; method: string; reference: string }>
  >({});
  const permissions = useMemo(
    () =>
      new Set(initialState?.currentUser?.permissions.map(({ code }) => code)),
    [initialState?.currentUser?.permissions],
  );
  const canCreate = permissions.has('shipment.create');
  const canRead = permissions.has('shipment.read');
  const canCreatePackage = permissions.has('package.create');
  const canReadCharges = permissions.has('billing.charge.read');
  const canCreateCharge = permissions.has('billing.charge.create');
  const canRecordPayment = permissions.has('billing.payment.create');
  const canUpdateStatus =
    permissions.has('shipment.update') || permissions.has('oms:manage');
  const canArchiveShipments =
    permissions.has('shipment.archive') || permissions.has('oms:manage');
  const getTrackingPageUrl = (trackingNumber: string) =>
    `${getPublicAppBaseUrl()}/track/${encodeURIComponent(trackingNumber)}`;

  const loadShipments = useCallback(
    async (
      nextPage = 1,
      search = '',
      sort: { sortBy?: string; sortOrder?: 'asc' | 'desc' } = sortState,
    ) => {
      if (!canRead) return;
      setListLoading(true);
      try {
        const result = await getShipments({
          page: nextPage,
          pageSize: 10,
          search: search.trim() || undefined,
          sortBy: sort.sortBy,
          sortOrder: sort.sortOrder,
        });
        setShipments(result.items);
        setSelectedShipmentIds([]);
        setTotal(result.total);
        setPage(result.page);
      } catch (error) {
        message.error(
          getApiErrorMessage(error, 'Không thể tải danh sách đơn vận chuyển.'),
        );
      } finally {
        setListLoading(false);
      }
    },
    [canRead, message, sortState],
  );

  const loadArchivedShipments = useCallback(async () => {
    if (!canRead || !canArchiveShipments) return;
    setArchivedShipmentsLoading(true);
    try {
      const result = await getShipments({
        page: 1,
        pageSize: 100,
        archived: true,
      });
      setArchivedShipments(result.items);
      setSelectedArchivedShipmentIds([]);
    } catch (error) {
      message.error(getApiErrorMessage(error, 'Không thể tải đơn đã lưu trữ.'));
    } finally {
      setArchivedShipmentsLoading(false);
    }
  }, [canArchiveShipments, canRead, message]);

  const loadShipmentStatusUpdates = useCallback(
    async (id: string) => {
      setStatusUpdatesLoading(true);
      try {
        setShipmentStatusUpdates(await getShipmentStatusUpdates(id));
      } catch (error) {
        message.error(
          getApiErrorMessage(error, 'Không thể tải lịch sử cập nhật.'),
        );
      } finally {
        setStatusUpdatesLoading(false);
      }
    },
    [message],
  );

  useEffect(() => {
    void loadShipments(1, '');
  }, [loadShipments]);

  const searchShipment = async (id = shipmentId) => {
    const normalizedId = id.trim();
    if (!normalizedId) {
      message.warning('Vui lòng nhập mã định danh đơn vận chuyển.');
      return;
    }
    setLoading(true);
    try {
      const result = await getShipment(normalizedId);
      setShipment(result);
      setShipmentId(result.id);
    } catch (error) {
      setShipment(undefined);
      message.error(
        getApiErrorMessage(
          error,
          'Không tìm thấy đơn. Hãy kiểm tra mã định danh và quyền truy cập.',
        ),
      );
    } finally {
      setLoading(false);
    }
  };

  const loadCharges = useCallback(
    async (id: string) => {
      if (!canReadCharges) return;
      try {
        setCharges(await getShipmentCharges(id));
      } catch (error) {
        message.error(
          getApiErrorMessage(error, 'Không thể tải cước phí của đơn.'),
        );
      }
    },
    [canReadCharges, message],
  );

  useEffect(() => {
    if (shipment?.id) void loadCharges(shipment.id);
  }, [loadCharges, shipment?.id]);

  const submitCharge = async () => {
    if (!shipment || !chargeCode.trim() || !chargeAmount.trim()) {
      message.warning('Nhập mã cước và số tiền cần thu.');
      return;
    }
    const normalizedAmount = normalizeMoneyAmount(chargeAmount);
    if (!normalizedAmount) {
      message.warning(
        'Số tiền không hợp lệ. Nhập số nguyên hoặc tối đa 2 số lẻ, ví dụ 1.000.000.',
      );
      return;
    }
    setSaving(true);
    try {
      await createShipmentCharge(shipment.id, {
        code: chargeCode.trim(),
        description: chargeDescription.trim() || undefined,
        amount: normalizedAmount,
        currency: 'VND',
      });
      setChargeCode('');
      setChargeDescription('');
      setChargeAmount('');
      message.success('Đã tạo khoản cước.');
      await loadCharges(shipment.id);
    } catch (error) {
      message.error(getApiErrorMessage(error, 'Không thể tạo khoản cước.'));
    } finally {
      setSaving(false);
    }
  };

  const submitPayment = async (charge: FreightCharge) => {
    const draft = paymentDrafts[charge.id];
    if (!draft?.amount.trim() || !draft.method.trim()) {
      message.warning('Nhập số tiền và phương thức thanh toán.');
      return;
    }
    const normalizedAmount = normalizeMoneyAmount(draft.amount);
    if (!normalizedAmount) {
      message.warning(
        'Số tiền thanh toán không hợp lệ. Nhập số nguyên hoặc tối đa 2 số lẻ.',
      );
      return;
    }
    setSaving(true);
    try {
      await recordChargePayment(charge.id, {
        amount: normalizedAmount,
        method: draft.method.trim(),
        reference: draft.reference.trim() || undefined,
      });
      setPaymentDrafts((current) => ({
        ...current,
        [charge.id]: { amount: '', method: '', reference: '' },
      }));
      message.success('Đã ghi nhận thanh toán.');
      if (shipment) await loadCharges(shipment.id);
    } catch (error) {
      message.error(
        getApiErrorMessage(error, 'Không thể ghi nhận thanh toán.'),
      );
    } finally {
      setSaving(false);
    }
  };

  const submitShipment = async (values: ShipmentForm) => {
    const originAddressInput = values.originAddress;
    const destinationAddressInput = values.destinationAddress;
    const hasAnyAddress = (address?: AddressValue) =>
      Boolean(
        address?.addressLine?.trim() ||
          address?.provinceCode ||
          address?.wardCode || address?.country?.trim() || address?.city?.trim() || address?.district?.trim() || address?.postalCode?.trim(),
      );
    if (
      (hasAnyAddress(values.senderAddress) &&
        !isCompleteAddress(values.senderAddress)) ||
      (hasAnyAddress(values.recipientAddress) &&
        !isCompleteAddress(values.recipientAddress))
    ) {
      message.error(
        'Nhập đủ địa chỉ Việt Nam hoặc địa chỉ nước ngoài và quốc gia.',
      );
      return false;
    }
    if (
      !isCompleteAddress(originAddressInput) ||
      !isCompleteAddress(destinationAddressInput)
    ) {
      message.error(
        'Nhập đủ địa chỉ lấy/giao hàng và quốc gia hoặc tỉnh/thành, phường/xã.',
      );
      return false;
    }

    setSaving(true);
    try {
      const formatAddress = async (address: CompleteAddress) => {
        if (address.international && address.country?.trim()) return [address.addressLine, address.district, address.city, address.postalCode, address.country].map((part) => part?.trim()).filter(Boolean).join(', ');
        if (!address.provinceCode || !address.wardCode) throw new Error("Địa chỉ chưa đầy đủ.");
        const resolved = await resolveAddress(
          address.provinceCode,
          address.wardCode,
        );
        return `${address.addressLine.trim()}, ${resolved.fullAddress}`;
      };
      const [originAddress, destinationAddress] = await Promise.all([
        formatAddress(originAddressInput),
        formatAddress(destinationAddressInput),
      ]);
      const created = await createShipment({
        sender: {
          ...values.sender,
          ...(isCompleteAddress(values.senderAddress)
            ? values.senderAddress.international ? { address: await formatAddress(values.senderAddress) } : {
                addressLine: values.senderAddress.addressLine,
                provinceCode: values.senderAddress.provinceCode,
                wardCode: values.senderAddress.wardCode,
              }
            : {}),
        },
        recipient: {
          ...values.recipient,
          ...(isCompleteAddress(values.recipientAddress)
            ? values.recipientAddress.international ? { address: await formatAddress(values.recipientAddress) } : {
                addressLine: values.recipientAddress.addressLine,
                provinceCode: values.recipientAddress.provinceCode,
                wardCode: values.recipientAddress.wardCode,
              }
            : {}),
        },
        originAddress,
        destinationAddress,
        declaredValue: values.declaredValue,
        notes: values.notes,
      });
      setShipment(created);
      setShipmentId(created.id);
      await loadShipments(1, '');
      setModalOpen(false);
      form.resetFields();
      message.success('Đã tạo đơn vận chuyển.');
      return true;
    } catch (error) {
      message.error(
        getApiErrorMessage(
          error,
          'Không thể tạo đơn vận chuyển. Vui lòng kiểm tra thông tin và quyền.',
        ),
      );
      return false;
    } finally {
      setSaving(false);
    }
  };

  const packageColumns: ProColumns<Shipment['packages'][number]>[] = [
    { title: 'Mã kiện / QR', dataIndex: 'trackingNumber', copyable: true },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      render: (_, item) => {
        const status = packageStatus[item.status] ?? {
          label: item.status,
          color: 'default',
        };
        return <Tag color={status.color}>{status.label}</Tag>;
      },
    },
    {
      title: 'Khối lượng',
      dataIndex: 'weightKg',
      render: (_, item) => (item.weightKg ? `${item.weightKg} kg` : 'Chưa cân'),
    },
    {
      title: 'Thao tác',
      valueType: 'option',
      render: (_, item) => (
        <Button
          type="link"
          icon={<ArrowRightOutlined />}
          onClick={() =>
            history.push(
              `/kien-hang?packageId=${encodeURIComponent(item.id)}&shipmentId=${encodeURIComponent(shipment?.id ?? item.shipmentId)}`,
            )
          }
        >
          Chi tiết
        </Button>
      ),
    },
  ];

  const printShipmentDocument = async (id: string) => {
    setPrintingShipmentId(id);
    await openDocument(() => fetchShipmentDocumentPdf(id), {
      filename: 'phieu-van-chuyen.pdf',
      onError: (error) =>
        message.error(
          getApiErrorMessage(error, 'Không thể tạo phiếu vận chuyển PDF.'),
        ),
    });
    setPrintingShipmentId(undefined);
  };

  const printShipmentPackageLabels = async () => {
    const shipmentsToPrint = selectedShipmentIds.length
      ? shipments.filter((item) => selectedShipmentIds.includes(item.id))
      : shipments;
    const packageIds = [
      ...new Set(
        shipmentsToPrint.flatMap((item) => item.packages.map(({ id }) => id)),
      ),
    ];
    if (!packageIds.length) {
      message.info('Không có kiện hàng trên trang này để in tem.');
      return;
    }
    if (packageIds.length > 200) {
      message.error('Mỗi lần chỉ in tối đa 200 tem kiện.');
      return;
    }

    setPrintingShipmentLabels(true);
    try {
      await openDocument(() => fetchPackageLabelsPdf(packageIds), {
        filename: `tem-kien-${packageIds.length}.pdf`,
        onError: (error) =>
          message.error(
            getApiErrorMessage(error, 'Không thể tạo tem kiện PDF.'),
          ),
      });
    } finally {
      setPrintingShipmentLabels(false);
    }
  };

  const statusLabel = (status: string) =>
    shipmentStatus[status]?.label ?? status;

  const openStatusModal = (row: Shipment) => {
    setStatusTarget(row);
  };

  const closeStatusModal = () => {
    setStatusTarget(undefined);
    statusForm.resetFields();
  };

  const submitStatusChange = async (values: {
    status?: string;
    note?: string;
  }) => {
    if (!statusTarget) return;
    const nextStatus = values.status?.trim();
    if (!nextStatus) {
      message.warning('Chọn trạng thái mới.');
      return;
    }
    const currentLabel = statusLabel(statusTarget.status);
    const nextLabel = statusLabel(nextStatus);
    setStatusSaving(true);
    try {
      const updated = await updateShipmentStatus(statusTarget.id, {
        status: nextStatus as ShipmentStatus,
        note: values.note?.trim() || undefined,
      });
      message.success(
        `Đã cập nhật trạng thái đơn ${updated.trackingNumber} thành ${statusLabel(updated.status)}.`,
      );
      closeStatusModal();
      setShipment((current) =>
        current?.id === updated.id ? updated : current,
      );
      await loadShipments(page, listSearch);
    } catch (error) {
      // 409 refusals carry the reason the screen can explain in Vietnamese.
      const code = getApiErrorCode(error);
      if (code === 'SHIPMENT_STATUS_INVALID') {
        message.error(`Không thể chuyển từ ${currentLabel} sang ${nextLabel}`);
      } else if (code === 'SHIPMENT_STATUS_UNCHANGED') {
        message.error('Đơn đã ở trạng thái này');
      } else if (code === 'SHIPMENT_HAS_ACTIVE_PACKAGES') {
        message.error(
          'Còn kiện của đơn đang trên chuyến, hãy dỡ/đóng chuyến trước',
        );
      } else {
        message.error(
          getApiErrorMessage(error, 'Không thể cập nhật trạng thái đơn.'),
        );
      }
    } finally {
      setStatusSaving(false);
    }
  };

  const resetStatusUpdateForm = () => {
    setEditingStatusUpdate(undefined);
    statusUpdateForm.setFieldsValue({
      label: '',
      description: null,
      occurredAt: dayjs(),
    });
  };

  const openShipmentStatusUpdates = (row: Shipment) => {
    setUpdatesTarget(row);
    setShipmentStatusUpdates([]);
    resetStatusUpdateForm();
    void loadShipmentStatusUpdates(row.id);
  };

  const closeShipmentStatusUpdates = () => {
    setUpdatesTarget(undefined);
    setEditingStatusUpdate(undefined);
    statusUpdateForm.resetFields();
  };

  const editShipmentStatusUpdate = (update: ShipmentStatusUpdate) => {
    setEditingStatusUpdate(update);
    statusUpdateForm.setFieldsValue({
      label: update.label,
      description: update.description,
      occurredAt: dayjs(update.occurredAt),
    });
  };

  const submitShipmentStatusUpdate = async (
    values: ShipmentStatusUpdateForm,
  ) => {
    if (!updatesTarget || !values.label?.trim()) return;
    const input = {
      label: values.label.trim(),
      description: values.description?.trim() || null,
      occurredAt: (values.occurredAt ?? dayjs()).toISOString(),
    };
    setStatusUpdateSaving(true);
    try {
      if (editingStatusUpdate) {
        await updateShipmentStatusUpdate(
          updatesTarget.id,
          editingStatusUpdate.id,
          input,
        );
        message.success('Đã cập nhật tiến độ đơn hàng.');
      } else {
        await createShipmentStatusUpdate(updatesTarget.id, input);
        message.success('Đã thêm cập nhật tiến độ.');
      }
      resetStatusUpdateForm();
      await loadShipmentStatusUpdates(updatesTarget.id);
    } catch (error) {
      message.error(
        getApiErrorMessage(error, 'Không thể lưu cập nhật tiến độ.'),
      );
    } finally {
      setStatusUpdateSaving(false);
    }
  };

  const removeShipmentStatusUpdate = async (update: ShipmentStatusUpdate) => {
    if (!updatesTarget) return;
    setDeletingStatusUpdateId(update.id);
    try {
      await deleteShipmentStatusUpdate(updatesTarget.id, update.id);
      if (editingStatusUpdate?.id === update.id) resetStatusUpdateForm();
      message.success('Đã xóa cập nhật tiến độ.');
      await loadShipmentStatusUpdates(updatesTarget.id);
    } catch (error) {
      message.error(
        getApiErrorMessage(error, 'Không thể xóa cập nhật tiến độ.'),
      );
    } finally {
      setDeletingStatusUpdateId(undefined);
    }
  };

  const openShipmentEdit = (row: Shipment) => {
    setEditShipmentTarget(row);
    shipmentEditForm.setFieldsValue({
      originAddress: row.originAddress,
      destinationAddress: row.destinationAddress,
      declaredValue: row.declaredValue,
      notes: row.notes,
    });
  };

  const submitShipmentEdit = async (values: ShipmentEditForm) => {
    if (!editShipmentTarget) return;
    setShipmentEditSaving(true);
    try {
      const updated = await updateShipment(editShipmentTarget.id, {
        originAddress: values.originAddress.trim(),
        destinationAddress: values.destinationAddress.trim(),
        declaredValue: values.declaredValue.trim(),
        notes: values.notes?.trim() || null,
      });
      setShipment((current) =>
        current?.id === updated.id ? updated : current,
      );
      setEditShipmentTarget(undefined);
      await loadShipments(page, listSearch);
      message.success('Đã cập nhật thông tin đơn vận chuyển.');
    } catch (error) {
      message.error(
        getApiErrorMessage(error, 'Không thể cập nhật đơn vận chuyển.'),
      );
    } finally {
      setShipmentEditSaving(false);
    }
  };

  const archiveSelectedShipments = async (ids = selectedShipmentIds) => {
    if (!ids.length) return;
    setArchiveSaving(true);
    try {
      await archiveShipments(ids);
      if (shipment && ids.includes(shipment.id)) setShipment(undefined);
      setSelectedShipmentIds([]);
      await loadShipments(page, listSearch);
      message.success(`Đã lưu trữ ${ids.length} đơn vận chuyển.`);
    } catch (error) {
      message.error(
        getApiErrorMessage(error, 'Không thể lưu trữ đơn vận chuyển.'),
      );
    } finally {
      setArchiveSaving(false);
    }
  };

  const restoreSelectedShipments = async () => {
    if (!selectedArchivedShipmentIds.length) return;
    setArchiveSaving(true);
    try {
      await restoreShipments(selectedArchivedShipmentIds);
      message.success(
        `Đã khôi phục ${selectedArchivedShipmentIds.length} đơn vận chuyển.`,
      );
      await Promise.all([
        loadArchivedShipments(),
        loadShipments(page, listSearch),
      ]);
    } catch (error) {
      message.error(
        getApiErrorMessage(error, 'Không thể khôi phục đơn vận chuyển.'),
      );
    } finally {
      setArchiveSaving(false);
    }
  };

  const shipmentColumns = [
    {
      title: 'Mã vận đơn',
      dataIndex: 'trackingNumber',
      key: 'trackingNumber',
      sorter: true,
      render: (_: unknown, row: Shipment) => (
        <Typography.Link
          onClick={() => {
            setShipmentId(row.id);
            void searchShipment(row.id);
          }}
        >
          {row.trackingNumber}
        </Typography.Link>
      ),
    },
    {
      title: 'Người gửi',
      render: (_: unknown, row: Shipment) =>
        `${row.sender.name} · ${row.sender.phone}`,
    },
    {
      title: 'Người nhận',
      render: (_: unknown, row: Shipment) =>
        `${row.recipient.name} · ${row.recipient.phone}`,
    },
    {
      title: 'Kiện',
      render: (_: unknown, row: Shipment) => row.packages.length,
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      sorter: true,
      render: (status: string) => (
        <Tag color={shipmentStatus[status]?.color ?? 'default'}>
          {shipmentStatus[status]?.label ?? status}
        </Tag>
      ),
    },
    {
      title: 'Ngày tạo',
      dataIndex: 'createdAt',
      key: 'createdAt',
      sorter: true,
      defaultSortOrder: 'descend' as const,
      render: (createdAt: string) =>
        new Intl.DateTimeFormat('vi-VN').format(new Date(createdAt)),
    },
    {
      title: 'Mã QR',
      render: (_: unknown, row: Shipment) => (
        <Space size={4}>
          <Tooltip title="Xem mã QR">
            <Button
              size="small"
              icon={<QrcodeOutlined />}
              onClick={(event) => {
                event.stopPropagation();
                setQrShipment(row);
              }}
            />
          </Tooltip>
          <Tooltip title="In phiếu vận chuyển">
            <Button
              size="small"
              icon={<PrinterOutlined />}
              loading={printingShipmentId === row.id}
              onClick={(event) => {
                event.stopPropagation();
                void printShipmentDocument(row.id);
              }}
            />
          </Tooltip>
        </Space>
      ),
    },
    ...(canUpdateStatus || canArchiveShipments
      ? [
          {
            title: 'Thao tác',
            key: 'statusUpdate',
            render: (_: unknown, row: Shipment) => (
              <Space size={4}>
                {canUpdateStatus ? (
                  <Tooltip title="Sửa thông tin đơn">
                    <Button
                      size="small"
                      icon={<EditOutlined />}
                      onClick={(event) => {
                        event.stopPropagation();
                        openShipmentEdit(row);
                      }}
                    />
                  </Tooltip>
                ) : null}
                {canUpdateStatus ? (
                  <Tooltip title="Cập nhật tiến độ">
                    <Button
                      size="small"
                      icon={<HistoryOutlined />}
                      onClick={(event) => {
                        event.stopPropagation();
                        openShipmentStatusUpdates(row);
                      }}
                    />
                  </Tooltip>
                ) : null}
                {canUpdateStatus && row.allowedNextStatuses?.length ? (
                  <Tooltip title="Đổi trạng thái đơn">
                    <Button
                      size="small"
                      icon={<SyncOutlined />}
                      onClick={(event) => {
                        event.stopPropagation();
                        openStatusModal(row);
                      }}
                    />
                  </Tooltip>
                ) : null}
                {canArchiveShipments ? (
                  <Popconfirm
                    title="Lưu trữ đơn vận chuyển này?"
                    description="Đơn có kiện thuộc chuyến hoạt động sẽ không thể lưu trữ."
                    okText="Lưu trữ"
                    cancelText="Hủy"
                    onConfirm={() => void archiveSelectedShipments([row.id])}
                  >
                    <Tooltip title="Xóa mềm (lưu trữ)">
                      <Button
                        danger
                        size="small"
                        icon={<DeleteOutlined />}
                        loading={archiveSaving}
                        onClick={(event) => event.stopPropagation()}
                      />
                    </Tooltip>
                  </Popconfirm>
                ) : null}
              </Space>
            ),
          },
        ]
      : []),
  ];

  return (
    <PageContainer
      title="Đơn vận chuyển"
      extra={
        canCreate ? (
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setModalOpen(true)}
          >
            Tạo đơn
          </Button>
        ) : null
      }
    >
      <Card style={{ marginBottom: 20 }}>
        <Space.Compact style={{ width: '100%', maxWidth: 720 }}>
          <Input
            allowClear
            value={shipmentId}
            onChange={(event) => setShipmentId(event.target.value)}
            onPressEnter={() => void searchShipment()}
            placeholder="Nhập mã định danh đơn vận chuyển"
          />
          <Button
            type="primary"
            icon={<SearchOutlined />}
            loading={loading}
            onClick={() => void searchShipment()}
          >
            Tra cứu
          </Button>
        </Space.Compact>
      </Card>

      {canRead ? (
        <Card
          title="Danh sách đơn vận chuyển"
          extra={
            <Space.Compact>
              <Input
                allowClear
                value={listSearch}
                onChange={(event) => setListSearch(event.target.value)}
                onPressEnter={() => void loadShipments(1, listSearch)}
                placeholder="Mã vận đơn, tên hoặc điện thoại"
                style={{ width: 280 }}
              />
              <Button
                icon={<SearchOutlined />}
                onClick={() => void loadShipments(1, listSearch)}
              >
                Tìm
              </Button>
              <Button
                icon={<ReloadOutlined />}
                onClick={() => void loadShipments(page, listSearch)}
              />
            </Space.Compact>
          }
          style={{ marginBottom: 20 }}
        >
          <Space wrap style={{ marginBottom: 12 }}>
            <Button
              icon={<PrinterOutlined />}
              loading={printingShipmentLabels}
              disabled={!shipments.some((item) => item.packages.length > 0)}
              onClick={() => void printShipmentPackageLabels()}
            >
              {selectedShipmentIds.length
                ? `In tem đơn đã chọn (${selectedShipmentIds.length})`
                : 'In tem trang này'}
            </Button>
            {canArchiveShipments ? (
              <>
                {selectedShipmentIds.length > 0 ? (
                  <Button
                    danger
                    icon={<DeleteOutlined />}
                    loading={archiveSaving}
                    onClick={() => void archiveSelectedShipments()}
                  >
                    Lưu trữ đã chọn ({selectedShipmentIds.length})
                  </Button>
                ) : null}
                <Button
                  onClick={() => {
                    setArchivedShipmentsOpen(true);
                    void loadArchivedShipments();
                  }}
                >
                  Lưu trữ
                </Button>
              </>
            ) : null}
          </Space>
          <Table<Shipment>
            rowKey="id"
            size="small"
            columns={shipmentColumns}
            dataSource={shipments}
            loading={listLoading}
            rowSelection={
              canArchiveShipments
                ? {
                    selectedRowKeys: selectedShipmentIds,
                    onChange: (keys) =>
                      setSelectedShipmentIds(keys.map(String)),
                  }
                : undefined
            }
            onRow={(row) => ({
              onClick: () => {
                setShipmentId(row.id);
                void searchShipment(row.id);
              },
            })}
            onChange={(pagination, _filters, sorter, extra) => {
              const nextSort = sortStateFromAntd(sorter, extra, {
                sortBy: 'createdAt',
                sortOrder: 'desc',
              });
              if (nextSort) {
                setSortState(nextSort);
                void loadShipments(1, listSearch, nextSort);
                return;
              }
              if (extra.action === 'paginate') {
                void loadShipments(pagination.current ?? 1, listSearch);
              }
            }}
            pagination={{
              current: page,
              pageSize: 10,
              total,
              showSizeChanger: false,
            }}
            locale={{ emptyText: 'Chưa có đơn vận chuyển phù hợp.' }}
          />
        </Card>
      ) : (
        <Card style={{ marginBottom: 20 }}>
          <Typography.Text type="secondary">
            Tài khoản hiện chỉ được tạo đơn, chưa có quyền đọc danh sách.
          </Typography.Text>
        </Card>
      )}

      {shipment ? (
        <Card
          title={
            <Space>
              <span>{shipment.trackingNumber}</span>
              <Tag color={shipmentStatus[shipment.status]?.color ?? 'default'}>
                {shipmentStatus[shipment.status]?.label ?? shipment.status}
              </Tag>
            </Space>
          }
          extra={
            <Space>
              {canUpdateStatus && shipment.allowedNextStatuses?.length ? (
                <Button
                  type="primary"
                  icon={<SyncOutlined />}
                  onClick={() => openStatusModal(shipment)}
                >
                  Cập nhật trạng thái
                </Button>
              ) : null}
              {canUpdateStatus ? (
                <Button
                  icon={<HistoryOutlined />}
                  onClick={() => openShipmentStatusUpdates(shipment)}
                >
                  Quản lý cập nhật
                </Button>
              ) : null}
              <Button
                icon={<QrcodeOutlined />}
                onClick={() => setQrShipment(shipment)}
              >
                QR tra cứu
              </Button>
              {canCreatePackage ? (
                <Button
                  icon={<PlusOutlined />}
                  onClick={() =>
                    history.push(
                      `/kien-hang?shipmentId=${encodeURIComponent(shipment.id)}`,
                    )
                  }
                >
                  Thêm kiện
                </Button>
              ) : null}
            </Space>
          }
        >
          <Descriptions column={{ xs: 1, md: 2 }} size="small">
            <Descriptions.Item label="Người gửi">
              {shipment.sender.name} · {shipment.sender.phone}
            </Descriptions.Item>
            <Descriptions.Item label="Người nhận">
              {shipment.recipient.name} · {shipment.recipient.phone}
            </Descriptions.Item>
            <Descriptions.Item label="Điểm gửi">
              {shipment.originAddress}
            </Descriptions.Item>
            <Descriptions.Item label="Điểm nhận">
              {shipment.destinationAddress}
            </Descriptions.Item>
            <Descriptions.Item label="Giá trị khai báo">
              {shipment.declaredValue}
            </Descriptions.Item>
            <Descriptions.Item label="Mã đơn">
              <Typography.Text copyable>{shipment.id}</Typography.Text>
            </Descriptions.Item>
          </Descriptions>
          {canReadCharges || canCreateCharge ? (
            <Card
              title="Cước phí và thanh toán"
              size="small"
              style={{ marginTop: 16 }}
            >
              {canCreateCharge ? (
                <Space wrap style={{ marginBottom: 16 }}>
                  <Input
                    value={chargeCode}
                    onChange={(event) => setChargeCode(event.target.value)}
                    placeholder="Mã khoản cước"
                    style={{ width: 180 }}
                  />
                  <Input
                    value={chargeDescription}
                    onChange={(event) =>
                      setChargeDescription(event.target.value)
                    }
                    placeholder="Mô tả"
                    style={{ width: 220 }}
                  />
                  <Input
                    inputMode="decimal"
                    value={chargeAmount}
                    onChange={(event) => setChargeAmount(event.target.value)}
                    placeholder="Số tiền (VND)"
                    style={{ width: 160 }}
                  />
                  <Button
                    type="primary"
                    loading={saving}
                    onClick={() => void submitCharge()}
                  >
                    Thêm khoản cước
                  </Button>
                </Space>
              ) : null}
              {canReadCharges ? (
                <Table<FreightCharge>
                  rowKey="id"
                  size="small"
                  dataSource={charges}
                  pagination={false}
                  columns={[
                    { title: 'Mã cước', dataIndex: 'code' },
                    {
                      title: 'Mô tả',
                      dataIndex: 'description',
                      render: (value: string | null) => value || '—',
                    },
                    {
                      title: 'Số tiền',
                      render: (_: unknown, row) =>
                        `${row.amount} ${row.currency}`,
                    },
                    {
                      title: 'Trạng thái',
                      dataIndex: 'status',
                      render: (value: string) => <Tag>{value}</Tag>,
                    },
                    {
                      title: 'Đã thu',
                      render: (_: unknown, row) =>
                        row.payments
                          .map(
                            (payment) =>
                              `${payment.amount} (${payment.method})`,
                          )
                          .join(', ') || '—',
                    },
                    {
                      title: 'Ghi nhận thanh toán',
                      render: (_: unknown, row) =>
                        canRecordPayment &&
                        !['PAID', 'VOID', 'REFUNDED'].includes(row.status) ? (
                          <Space wrap>
                            <Input
                              inputMode="decimal"
                              value={paymentDrafts[row.id]?.amount ?? ''}
                              onChange={(event) =>
                                setPaymentDrafts((current) => ({
                                  ...current,
                                  [row.id]: {
                                    amount: event.target.value,
                                    method: current[row.id]?.method ?? '',
                                    reference: current[row.id]?.reference ?? '',
                                  },
                                }))
                              }
                              placeholder="Số tiền"
                              style={{ width: 110 }}
                            />
                            <Input
                              value={paymentDrafts[row.id]?.method ?? ''}
                              onChange={(event) =>
                                setPaymentDrafts((current) => ({
                                  ...current,
                                  [row.id]: {
                                    amount: current[row.id]?.amount ?? '',
                                    method: event.target.value,
                                    reference: current[row.id]?.reference ?? '',
                                  },
                                }))
                              }
                              placeholder="Phương thức"
                              style={{ width: 130 }}
                            />
                            <Input
                              value={paymentDrafts[row.id]?.reference ?? ''}
                              onChange={(event) =>
                                setPaymentDrafts((current) => ({
                                  ...current,
                                  [row.id]: {
                                    amount: current[row.id]?.amount ?? '',
                                    method: current[row.id]?.method ?? '',
                                    reference: event.target.value,
                                  },
                                }))
                              }
                              placeholder="Mã tham chiếu"
                              style={{ width: 130 }}
                            />
                            <Button
                              size="small"
                              loading={saving}
                              onClick={() => void submitPayment(row)}
                            >
                              Ghi nhận
                            </Button>
                          </Space>
                        ) : null,
                    },
                  ]}
                  locale={{ emptyText: 'Đơn này chưa có khoản cước.' }}
                />
              ) : (
                <Typography.Text type="secondary">
                  Tài khoản có thể tạo cước nhưng không có quyền xem các khoản
                  hiện có.
                </Typography.Text>
              )}
            </Card>
          ) : null}
          <Space align="start" size={16} style={{ marginTop: 16 }}>
            <QRCode
              value={getTrackingPageUrl(shipment.trackingNumber)}
              size={160}
              bordered={false}
            />
            <Space direction="vertical" size={4}>
              <Typography.Text strong>QR tra cứu vận đơn</Typography.Text>
              <Typography.Link
                href={`/track/${encodeURIComponent(shipment.trackingNumber)}`}
                target="_blank"
                rel="noreferrer"
              >
                Mở trang theo dõi công khai
              </Typography.Link>
            </Space>
          </Space>
          <ProTable<Shipment['packages'][number]>
            headerTitle="Danh sách kiện thuộc đơn"
            rowKey="id"
            search={false}
            options={false}
            toolBarRender={false}
            columns={packageColumns}
            dataSource={shipment.packages}
            pagination={false}
            locale={{ emptyText: 'Đơn này chưa có kiện hàng.' }}
            style={{ marginTop: 16 }}
          />
        </Card>
      ) : null}

      <Modal
        title={`Sửa đơn vận chuyển${editShipmentTarget ? ` · ${editShipmentTarget.trackingNumber}` : ''}`}
        open={Boolean(editShipmentTarget)}
        onCancel={() => setEditShipmentTarget(undefined)}
        onOk={() => shipmentEditForm.submit()}
        confirmLoading={shipmentEditSaving}
        okText="Lưu thay đổi"
        cancelText="Hủy"
        width={720}
        destroyOnHidden
        styles={{
          body: {
            maxHeight: 'calc(85vh - 120px)',
            overflowY: 'auto',
            overflowX: 'hidden',
            padding: '16px 24px',
          },
        }}
      >
        <Form<ShipmentEditForm>
          form={shipmentEditForm}
          layout="vertical"
          onFinish={(values) => void submitShipmentEdit(values)}
        >
          <Row gutter={[16, 0]}>
            <Col xs={24} sm={12}>
              <Form.Item
                label="Địa chỉ lấy hàng"
                name="originAddress"
                rules={[
                  {
                    required: true,
                    whitespace: true,
                    message: 'Nhập địa chỉ lấy hàng.',
                  },
                ]}
              >
                <Input.TextArea rows={3} maxLength={500} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item
                label="Địa chỉ giao hàng"
                name="destinationAddress"
                rules={[
                  {
                    required: true,
                    whitespace: true,
                    message: 'Nhập địa chỉ giao hàng.',
                  },
                ]}
              >
                <Input.TextArea rows={3} maxLength={500} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item
                label="Giá trị khai báo"
                name="declaredValue"
                rules={[
                  {
                    required: true,
                    pattern: /^\d+(?:\.\d{1,2})?$/,
                    message: 'Nhập số tiền hợp lệ, tối đa 2 số thập phân.',
                  },
                ]}
              >
                <Input inputMode="decimal" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item label="Ghi chú" name="notes">
                <Input maxLength={2000} />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>

      <Modal
        title="Kho lưu trữ đơn vận chuyển"
        open={archivedShipmentsOpen}
        onCancel={() => setArchivedShipmentsOpen(false)}
        footer={[
          <Button
            key="restore"
            type="primary"
            disabled={!selectedArchivedShipmentIds.length}
            loading={archiveSaving}
            onClick={() => void restoreSelectedShipments()}
          >
            Khôi phục đã chọn ({selectedArchivedShipmentIds.length})
          </Button>,
        ]}
        width={820}
        destroyOnHidden
        styles={{
          body: {
            maxHeight: 'calc(85vh - 120px)',
            overflowY: 'auto',
            overflowX: 'hidden',
            padding: '16px 24px',
          },
        }}
      >
        <Table<Shipment>
          rowKey="id"
          size="small"
          loading={archivedShipmentsLoading}
          dataSource={archivedShipments}
          pagination={{ pageSize: 10, size: 'small' }}
          rowSelection={{
            selectedRowKeys: selectedArchivedShipmentIds,
            onChange: (keys) =>
              setSelectedArchivedShipmentIds(keys.map(String)),
          }}
          columns={[
            { title: 'Mã vận đơn', dataIndex: 'trackingNumber' },
            {
              title: 'Người gửi',
              render: (_: unknown, row) => row.sender.name,
            },
            {
              title: 'Người nhận',
              render: (_: unknown, row) => row.recipient.name,
            },
            {
              title: 'Trạng thái',
              dataIndex: 'status',
              render: (status: string) => (
                <Tag color={shipmentStatus[status]?.color ?? 'default'}>
                  {shipmentStatus[status]?.label ?? status}
                </Tag>
              ),
            },
          ]}
          locale={{ emptyText: 'Kho lưu trữ chưa có đơn vận chuyển.' }}
        />
      </Modal>

      <Modal
        title={
          updatesTarget
            ? `Cập nhật tiến độ · ${updatesTarget.trackingNumber}`
            : 'Cập nhật tiến độ'
        }
        open={Boolean(updatesTarget)}
        onCancel={closeShipmentStatusUpdates}
        footer={null}
        width={760}
        destroyOnHidden
        styles={{
          body: {
            maxHeight: 'calc(85vh - 120px)',
            overflowY: 'auto',
            overflowX: 'hidden',
            padding: '16px 24px',
          },
        }}
      >
        <Typography.Paragraph type="secondary">
          Các cập nhật này hiển thị trên trang tra cứu công khai, không thay đổi
          trạng thái nghiệp vụ của đơn.
        </Typography.Paragraph>
        <Form<ShipmentStatusUpdateForm>
          form={statusUpdateForm}
          layout="vertical"
          onFinish={(values) => void submitShipmentStatusUpdate(values)}
        >
          <Form.Item
            label="Nội dung trạng thái"
            name="label"
            rules={[
              {
                required: true,
                whitespace: true,
                message: 'Nhập nội dung trạng thái.',
              },
            ]}
          >
            <Input
              maxLength={128}
              showCount
              placeholder="Ví dụ: Đã đến kho trung chuyển"
            />
          </Form.Item>
          <Form.Item label="Thông tin hiển thị khách hàng" name="description">
            <Input.TextArea
              rows={2}
              maxLength={500}
              showCount
              placeholder="Thông tin bổ sung (không bắt buộc)"
            />
          </Form.Item>
          <Form.Item
            label="Thời điểm cập nhật"
            name="occurredAt"
            rules={[{ required: true, message: 'Chọn thời điểm cập nhật.' }]}
          >
            <DatePicker
              showTime
              format="DD/MM/YYYY HH:mm"
              style={{ width: '100%' }}
            />
          </Form.Item>
          <Space style={{ marginBottom: 16 }}>
            <Button
              type="primary"
              htmlType="submit"
              loading={statusUpdateSaving}
            >
              {editingStatusUpdate ? 'Lưu thay đổi' : 'Thêm cập nhật'}
            </Button>
            {editingStatusUpdate ? (
              <Button onClick={resetStatusUpdateForm}>Hủy sửa</Button>
            ) : null}
          </Space>
        </Form>
        <Table<ShipmentStatusUpdate>
          rowKey="id"
          size="small"
          loading={statusUpdatesLoading}
          dataSource={shipmentStatusUpdates}
          pagination={false}
          columns={[
            { title: 'Trạng thái', dataIndex: 'label', width: 180 },
            {
              title: 'Thông tin',
              dataIndex: 'description',
              render: (description: string | null) => description || '—',
            },
            {
              title: 'Thời điểm',
              dataIndex: 'occurredAt',
              width: 150,
              render: (occurredAt: string) =>
                new Intl.DateTimeFormat('vi-VN', {
                  dateStyle: 'short',
                  timeStyle: 'short',
                }).format(new Date(occurredAt)),
            },
            {
              title: 'Thao tác',
              key: 'actions',
              width: 130,
              render: (_: unknown, update: ShipmentStatusUpdate) => (
                <Space size={4}>
                  <Button
                    type="link"
                    size="small"
                    icon={<EditOutlined />}
                    onClick={() => editShipmentStatusUpdate(update)}
                  >
                    Sửa
                  </Button>
                  <Popconfirm
                    title="Xóa cập nhật này?"
                    description="Cập nhật sẽ bị ẩn khỏi trang tra cứu."
                    okText="Xóa"
                    cancelText="Hủy"
                    onConfirm={() => void removeShipmentStatusUpdate(update)}
                  >
                    <Button
                      danger
                      type="link"
                      size="small"
                      icon={<DeleteOutlined />}
                      loading={deletingStatusUpdateId === update.id}
                    >
                      Xóa
                    </Button>
                  </Popconfirm>
                </Space>
              ),
            },
          ]}
          locale={{ emptyText: 'Chưa có cập nhật tiến độ.' }}
        />
      </Modal>

      <Modal
        title="QR tra cứu đơn vận chuyển"
        open={Boolean(qrShipment)}
        onCancel={() => setQrShipment(undefined)}
        footer={null}
        destroyOnHidden
      >
        {qrShipment ? (
          <Space
            direction="vertical"
            align="center"
            size={16}
            style={{ display: 'flex', padding: '12px 0' }}
          >
            <Typography.Text strong>
              {qrShipment.trackingNumber}
            </Typography.Text>
            <QRCode
              value={getTrackingPageUrl(qrShipment.trackingNumber)}
              size={280}
              errorLevel="H"
            />
            <Typography.Text type="secondary">
              Quét mã bằng camera để xem trạng thái vận đơn.
            </Typography.Text>
            <Typography.Link
              href={getTrackingPageUrl(qrShipment.trackingNumber)}
              target="_blank"
              rel="noreferrer"
            >
              Mở trang tra cứu
            </Typography.Link>
          </Space>
        ) : null}
      </Modal>

      <Modal
        title="Cập nhật trạng thái đơn vận chuyển"
        open={Boolean(statusTarget)}
        onCancel={closeStatusModal}
        onOk={() => statusForm.submit()}
        confirmLoading={statusSaving}
        okText="Cập nhật"
        cancelText="Hủy"
        destroyOnHidden
      >
        {statusTarget ? (
          <Form<{ status?: string; note?: string }>
            form={statusForm}
            layout="vertical"
            onFinish={submitStatusChange}
          >
            <Typography.Paragraph type="secondary">
              Đơn {statusTarget.trackingNumber} đang ở trạng thái{' '}
              <Typography.Text strong>
                {statusLabel(statusTarget.status)}
              </Typography.Text>
              .
            </Typography.Paragraph>
            <Form.Item
              label="Trạng thái mới"
              name="status"
              rules={[{ required: true, message: 'Chọn trạng thái mới.' }]}
            >
              <Select
                placeholder="Chọn trạng thái mới"
                options={(statusTarget.allowedNextStatuses ?? []).map(
                  (value) => ({
                    value,
                    label: shipmentStatus[value]?.label ?? value,
                  }),
                )}
              />
            </Form.Item>
            {pendingStatus === 'CANCELLED' ? (
              <Alert
                type="warning"
                showIcon
                style={{ marginBottom: 16 }}
                message="Hủy đơn là trạng thái cuối, không thể đổi lại."
              />
            ) : null}
            <Form.Item label="Ghi chú" name="note">
              <Input.TextArea
                rows={3}
                maxLength={500}
                showCount
                placeholder="Ghi chú cho lần cập nhật (không bắt buộc)"
              />
            </Form.Item>
          </Form>
        ) : null}
      </Modal>

      <Modal
        title="Tạo đơn vận chuyển"
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={() => form.submit()}
        confirmLoading={saving}
        okText="Tạo đơn"
        cancelText="Hủy"
        width={760}
        destroyOnHidden
      >
        <Form<ShipmentForm>
          form={form}
          layout="vertical"
          initialValues={{ declaredValue: '0' }}
          onFinish={submitShipment}
        >
          <Typography.Title level={5}>Thông tin người gửi</Typography.Title>
          <Space align="start" style={{ display: 'flex' }} wrap>
            <Form.Item
              label="Họ tên"
              name={['sender', 'name']}
              rules={[{ required: true, message: 'Nhập tên người gửi.' }]}
            >
              <Input maxLength={255} />
            </Form.Item>
            <Form.Item
              label="Số điện thoại"
              name={['sender', 'phone']}
              rules={[{ required: true, message: 'Nhập số điện thoại.' }]}
            >
              <Input maxLength={32} />
            </Form.Item>
            <Form.Item label="Email" name={['sender', 'email']}>
              <Input type="email" maxLength={320} />
            </Form.Item>
          </Space>
          <Form.Item label="Địa chỉ người gửi" name="senderAddress">
            <AddressFields allowInternational />
          </Form.Item>

          <Typography.Title level={5}>Thông tin người nhận</Typography.Title>
          <Space align="start" style={{ display: 'flex' }} wrap>
            <Form.Item
              label="Họ tên"
              name={['recipient', 'name']}
              rules={[{ required: true, message: 'Nhập tên người nhận.' }]}
            >
              <Input maxLength={255} />
            </Form.Item>
            <Form.Item
              label="Số điện thoại"
              name={['recipient', 'phone']}
              rules={[{ required: true, message: 'Nhập số điện thoại.' }]}
            >
              <Input maxLength={32} />
            </Form.Item>
            <Form.Item label="Email" name={['recipient', 'email']}>
              <Input type="email" maxLength={320} />
            </Form.Item>
          </Space>
          <Form.Item label="Địa chỉ người nhận" name="recipientAddress">
            <AddressFields allowInternational />
          </Form.Item>

          <Space align="start" style={{ display: 'flex' }} wrap>
            <Form.Item
              label="Địa chỉ lấy hàng"
              name="originAddress"
              rules={[
                { required: true, message: 'Chọn địa chỉ lấy hàng.' },
                {
                  validator: async (_, value?: AddressValue) => {
                    if (
                      isCompleteAddress(value)
                    )
                      return;
                    throw new Error(
                      'Nhập địa chỉ và quốc gia hoặc chọn tỉnh/thành, phường/xã.',
                    );
                  },
                },
              ]}
            >
              <AddressFields allowInternational />
            </Form.Item>
            <Form.Item
              label="Địa chỉ giao hàng"
              name="destinationAddress"
              rules={[
                { required: true, message: 'Chọn địa chỉ giao hàng.' },
                {
                  validator: async (_, value?: AddressValue) => {
                    if (
                      isCompleteAddress(value)
                    )
                      return;
                    throw new Error(
                      'Nhập địa chỉ và quốc gia hoặc chọn tỉnh/thành, phường/xã.',
                    );
                  },
                },
              ]}
            >
              <AddressFields allowInternational />
            </Form.Item>
          </Space>
          <Form.Item
            label="Giá trị khai báo"
            name="declaredValue"
            rules={[
              { required: true, message: 'Nhập giá trị khai báo.' },
              {
                pattern: /^\d+(?:\.\d{1,2})?$/,
                message: 'Nhập số tiền hợp lệ, tối đa 2 chữ số thập phân.',
              },
            ]}
          >
            <Input suffix="₫" inputMode="decimal" />
          </Form.Item>
          <Form.Item label="Ghi chú" name="notes">
            <Input.TextArea rows={2} maxLength={2000} />
          </Form.Item>
        </Form>
      </Modal>
    </PageContainer>
  );
};

export default ShipmentsPage;
