import React, { useState, useEffect } from 'react';

interface NumericInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> {
  value: number;
  onChange: (value: number) => void;
  fallbackValue?: number;
  integer?: boolean;
  min?: number;
  max?: number;
}

/**
 * Controlled numeric input that preserves an empty string while the user is
 * actively editing (e.g. backspacing a digit) and only commits the fallback
 * (default 0) when blurred with no value entered.
 */
export const NumericInput: React.FC<NumericInputProps> = ({
  value,
  onChange,
  fallbackValue = 0,
  integer = false,
  min,
  max,
  onFocus,
  onBlur,
  ...rest
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState<string>(String(value));

  useEffect(() => {
    if (!isEditing) {
      setDraft(String(value));
    }
  }, [value, isEditing]);

  const clamp = (num: number): number => {
    let result = num;
    if (min !== undefined) result = Math.max(min, result);
    if (max !== undefined) result = Math.min(max, result);
    return result;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setDraft(raw);

    if (raw.trim() === '' || raw === '-' || raw === '.') {
      return;
    }

    const parsed = integer ? parseInt(raw, 10) : parseFloat(raw);
    if (!isNaN(parsed)) {
      onChange(clamp(parsed));
    }
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    setIsEditing(true);
    setDraft(String(value));
    onFocus?.(e);
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    setIsEditing(false);
    const trimmed = draft.trim();
    const parsed = integer ? parseInt(trimmed, 10) : parseFloat(trimmed);

    if (trimmed === '' || isNaN(parsed)) {
      const resolved = clamp(fallbackValue);
      setDraft(String(resolved));
      onChange(resolved);
    } else {
      const clamped = clamp(parsed);
      setDraft(String(clamped));
      onChange(clamped);
    }
    onBlur?.(e);
  };

  return (
    <input
      {...rest}
      type="number"
      min={min}
      max={max}
      value={isEditing ? draft : String(value)}
      onChange={handleChange}
      onFocus={handleFocus}
      onBlur={handleBlur}
    />
  );
};
