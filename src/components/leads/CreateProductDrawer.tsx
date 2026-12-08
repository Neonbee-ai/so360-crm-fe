import React, { useState } from 'react';
import { Button, Drawer, TextField, NumberInput, Select, RadioGroup } from '@so360/design-system';
import { Loader2 } from 'lucide-react';
import { crmService } from '../../services/crmService';
import { describeApiError } from '../../utils/apiErrorMessage';
import type { InventoryItem } from '../../types/crm';

export type TaskMode = 'per_line' | 'per_unit';

export const UNIT_OPTIONS = ['pcs', 'set', 'kg', 'm', 'sqm', 'hour', 'day'].map((u) => ({ value: u, label: u }));

export const TASK_MODE_OPTIONS: ReadonlyArray<{ value: TaskMode; label: string }> = [
    { value: 'per_line', label: 'One task per line' },
    { value: 'per_unit', label: 'One task per unit' },
];

interface Props {
    leadId: string;
    onClose: () => void;
    /** The created inventory item; the caller adds it to the lead as a selected product. */
    onCreated: (item: InventoryItem) => void;
}

/**
 * Pulse b1512967: create a product inline from a lead (Comb Drawer form,
 * <= 8 fields). Name and a non-negative price are required; SKU is optional.
 */
export default function CreateProductDrawer({ leadId, onClose, onCreated }: Props) {
    const [name, setName] = useState('');
    const [sku, setSku] = useState('');
    const [price, setPrice] = useState<number | null>(0);
    const [unit, setUnit] = useState('pcs');
    const [taskMode, setTaskMode] = useState<TaskMode>('per_line');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [touched, setTouched] = useState(false);

    const nameMissing = name.trim() === '';
    const priceInvalid = price == null || !Number.isFinite(price) || price < 0;

    const submit = async () => {
        setTouched(true);
        if (nameMissing || priceInvalid || saving) return;
        setSaving(true);
        setError(null);
        try {
            const item = await crmService.createLeadItem(leadId, {
                name: name.trim(),
                ...(sku.trim() ? { sku: sku.trim() } : {}),
                price: price as number,
                unit,
                task_mode: taskMode,
            });
            onCreated(item);
        } catch (e) {
            setError(describeApiError(e, 'Could not create the product.'));
            setSaving(false);
        }
    };

    return (
        <Drawer
            isOpen
            onClose={onClose}
            title="Create new product"
            size="md"
            data-testid="create-product-drawer"
            footer={
                <div className="flex justify-end gap-2">
                    <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
                    <Button type="button" onClick={submit} disabled={saving}>
                        {saving && <Loader2 size={14} className="animate-spin" />}
                        Create product
                    </Button>
                </div>
            }
        >
            <div className="space-y-4">
                <TextField
                    name="create-product-name"
                    id="create-product-name"
                    label="Name"
                    value={name}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setName(e.target.value)}
                    error={touched && nameMissing ? 'Name is required' : undefined}
                    autoFocus
                />
                <TextField
                    name="create-product-sku"
                    id="create-product-sku"
                    label="SKU (optional)"
                    value={sku}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSku(e.target.value)}
                />
                <NumberInput
                    name="create-product-price"
                    label="Price"
                    min={0}
                    value={price}
                    onChange={(v: number | null) => setPrice(v)}
                    error={touched && priceInvalid ? 'Price must be 0 or more' : undefined}
                />
                <Select
                    name="create-product-unit"
                    label="Unit"
                    value={unit}
                    options={UNIT_OPTIONS}
                    onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setUnit(e.target.value)}
                />
                <RadioGroup
                    name="create-product-task-mode"
                    label="Project tasks"
                    value={taskMode}
                    onChange={(v: string) => setTaskMode(v as TaskMode)}
                    options={TASK_MODE_OPTIONS.map((o) => ({ ...o }))}
                />
                {error && (
                    <p role="alert" className="text-xs text-danger bg-danger/10 border border-danger/30 rounded-nb px-3 py-2">{error}</p>
                )}
            </div>
        </Drawer>
    );
}
