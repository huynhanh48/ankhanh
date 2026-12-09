import { App, Input, Select, Space } from 'antd';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  getApiErrorMessage,
  getAddressProvinces,
  getAddressWards,
  type AddressProvince,
  type AddressWard,
} from '@/services/ankhanh/api';
import { findProvinceCoordinates } from '@/utils/vietnamProvinces';

export type AddressValue = {
  addressLine?: string;
  international?: boolean;
  country?: string;
  city?: string;
  district?: string;
  postalCode?: string;
  provinceCode?: string;
  wardCode?: string;
};

type AddressFieldsProps = {
  value?: AddressValue;
  allowInternational?: boolean;
  onChange?: (value: AddressValue) => void;
  onProvinceSelect?: (province: { code: string; name: string; coordinates: [number, number] | null }) => void;
};

const AddressFields: React.FC<AddressFieldsProps> = ({ value, onChange, onProvinceSelect, allowInternational = false }) => {
  const { message } = App.useApp();
  const [provinces, setProvinces] = useState<AddressProvince[]>([]);
  const [wards, setWards] = useState<AddressWard[]>([]);
  const [provinceLoading, setProvinceLoading] = useState(false);
  const [wardLoading, setWardLoading] = useState(false);
  const wardRequest = useRef(0);

  useEffect(() => {
    let active = true;
    setProvinceLoading(true);
    getAddressProvinces()
      .then(({ items }) => {
        if (active) setProvinces(items);
      })
      .catch((error: unknown) => {
        if (active) {
          message.error(
            getApiErrorMessage(
              error,
              'Không thể tải tỉnh, thành. Kiểm tra API và quyền location.read.',
            ),
          );
        }
      })
      .finally(() => {
        if (active) setProvinceLoading(false);
      });

    return () => {
      active = false;
    };
  }, [message]);

  const loadWards = useCallback(async (provinceCode: string, search?: string) => {
    const requestId = ++wardRequest.current;
    setWardLoading(true);
    try {
      const { items } = await getAddressWards(provinceCode, {
        page: 1,
        pageSize: 200,
        search: search?.trim() || undefined,
      });
      if (requestId === wardRequest.current) setWards(items);
    } catch (error) {
      if (requestId === wardRequest.current) {
        setWards([]);
        message.error(
          getApiErrorMessage(
            error,
            'Không thể tải phường, xã. Kiểm tra API và quyền location.read.',
          ),
        );
      }
    } finally {
      if (requestId === wardRequest.current) setWardLoading(false);
    }
  }, [message]);

  useEffect(() => {
    setWards([]);
    if (value?.provinceCode) {
      void loadWards(value.provinceCode);
    }
    return () => {
      wardRequest.current += 1;
    };
  }, [loadWards, value?.provinceCode]);

  const update = (patch: Partial<AddressValue>) => {
    onChange?.({ ...value, ...patch });
  };

  return (
    <Space direction="vertical" size={8} style={{ display: 'flex' }}>
      {allowInternational && (
        <Select
          aria-label="Loại địa chỉ: Việt Nam hoặc nước ngoài"
          value={value?.international ? 'international' : 'VN'}
          options={[{ value: 'VN', label: 'Việt Nam' }, { value: 'international', label: 'Nước ngoài — nhập thành phố/quận/phường' }]}
          onChange={(mode) => onChange?.({ addressLine: value?.addressLine, international: mode === 'international' })}
        />
      )}
      {allowInternational && value?.international && (
        <Input aria-label="Quốc gia" placeholder="Quốc gia (bắt buộc)" maxLength={100}
          value={value.country} onChange={(event) => update({ country: event.target.value })} />
      )}
      <Input
        maxLength={255}
        value={value?.addressLine}
        onChange={(event) => update({ addressLine: event.target.value })}
        placeholder={value?.international ? "Địa chỉ đầy đủ: đường, thành phố/bang, mã bưu chính" : "Số nhà, tên đường, thôn/xóm"}
      />
      {allowInternational && value?.international && <>
        <Input aria-label="Thành phố hoặc tỉnh nước ngoài" placeholder="Nhập thành phố/tỉnh — ví dụ: Bangkok" maxLength={60}
          value={value.city} onChange={(event) => update({ city: event.target.value })} />
        <Input aria-label="Quận huyện phường nước ngoài" placeholder="Nhập quận/huyện/phường — ví dụ: Watthana, Khlong Toei Nuea" maxLength={50}
          value={value.district} onChange={(event) => update({ district: event.target.value })} />
        <Input aria-label="Mã bưu chính" placeholder="Mã bưu chính (nếu có)" maxLength={20}
          value={value.postalCode} onChange={(event) => update({ postalCode: event.target.value })} />
      </>}
      {!value?.international && <Space.Compact block>
        <Select
          allowClear
          showSearch
          optionFilterProp="label"
          loading={provinceLoading}
          value={value?.provinceCode}
          placeholder="Chọn tỉnh, thành"
          style={{ width: '50%' }}
          options={provinces.map((province) => ({
            value: province.code,
            label: province.name,
          }))}
          onChange={(provinceCode?: string) => {
            update({ provinceCode, wardCode: undefined });
            if (provinceCode) {
              const selected = provinces.find((p) => p.code === provinceCode);
              if (selected) {
                const coords = findProvinceCoordinates(selected.name);
                onProvinceSelect?.({
                  code: selected.code,
                  name: selected.name,
                  coordinates: coords,
                });
              }
            }
          }}
        />
        <Select
          allowClear
          showSearch
          filterOption={false}
          loading={wardLoading}
          value={value?.wardCode}
          placeholder="Chọn phường, xã"
          style={{ width: '50%' }}
          options={wards.map((ward) => ({
            value: ward.code,
            label: ward.name,
          }))}
          disabled={!value?.provinceCode}
          onSearch={(search) => {
            if (value?.provinceCode) void loadWards(value.provinceCode, search);
          }}
          onChange={(wardCode?: string) => update({ wardCode })}
        />
      </Space.Compact>}
    </Space>
  );
};

export default AddressFields;
