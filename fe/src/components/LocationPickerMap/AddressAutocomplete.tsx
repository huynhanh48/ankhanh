import { EnvironmentOutlined, LoadingOutlined, SearchOutlined } from '@ant-design/icons';
import { AutoComplete, Flex, Input, Typography } from 'antd';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  getPlaceDetail,
  type PlaceDetail,
  type PlacePrediction,
  searchPlaces,
} from '@/services/ankhanh/api';

type Props = {
  placeholder?: string;
  onSelectPlace?: (place: PlaceDetail) => void;
  style?: React.CSSProperties;
  value?: string;
  onChange?: (value: string) => void;
};

export const AddressAutocomplete: React.FC<Props> = ({
  placeholder = 'Nhập tên đường, tòa nhà, địa danh...',
  onSelectPlace,
  style,
  value,
  onChange,
}) => {
  const [query, setQuery] = useState(value ?? '');
  const [options, setOptions] = useState<Array<{ value: string; label: React.ReactNode; raw: PlacePrediction }>>([]);
  const [loading, setLoading] = useState(false);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestRequest = useRef<number>(0);

  useEffect(() => {
    if (value !== undefined && value !== query) {
      setQuery(value);
    }
  }, [value]);

  const handleSearch = useCallback((text: string) => {
    setQuery(text);
    onChange?.(text);

    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
    }

    if (!text || text.trim().length < 2) {
      setOptions([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const requestId = ++latestRequest.current;

    debounceTimer.current = setTimeout(async () => {
      try {
        const predictions = await searchPlaces(text);
        if (requestId !== latestRequest.current) return;

        setOptions(
          predictions.map((item) => ({
            value: item.placeId,
            raw: item,
            label: (
              <Flex gap={8} align="flex-start" style={{ padding: '4px 0' }}>
                <EnvironmentOutlined style={{ color: '#1677ff', marginTop: 3, flexShrink: 0 }} />
                <div style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
                  <Typography.Text strong ellipsis style={{ display: 'block', fontSize: 13 }}>
                    {item.mainText}
                  </Typography.Text>
                  <Typography.Text type="secondary" ellipsis style={{ display: 'block', fontSize: 11 }}>
                    {item.secondaryText}
                  </Typography.Text>
                </div>
              </Flex>
            ),
          })),
        );
      } catch {
        if (requestId === latestRequest.current) {
          setOptions([]);
        }
      } finally {
        if (requestId === latestRequest.current) {
          setLoading(false);
        }
      }
    }, 350);
  }, [onChange]);

  const handleSelect = async (placeId: string) => {
    const selectedOption = options.find((opt) => opt.value === placeId);
    if (selectedOption) {
      setQuery(selectedOption.raw.description);
      onChange?.(selectedOption.raw.description);
    }
    setLoading(true);
    try {
      const detail = await getPlaceDetail(placeId);
      onSelectPlace?.(detail);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AutoComplete
      value={query}
      options={options}
      onSearch={handleSearch}
      onSelect={handleSelect}
      style={{ width: '100%', ...style }}
    >
      <Input
        allowClear
        placeholder={placeholder}
        prefix={<SearchOutlined style={{ color: '#8c8c8c' }} />}
        suffix={loading ? <LoadingOutlined spin style={{ color: '#1677ff' }} /> : null}
      />
    </AutoComplete>
  );
};

export default AddressAutocomplete;

