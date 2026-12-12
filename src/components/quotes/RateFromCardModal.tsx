import React, { useState } from 'react';
import { Alert, Button, Grid, GridItem, Modal, NumberInput, Select, Stack, TextField } from '@so360/design-system';
import { formatCurrency } from '@so360/formatters';
import { useBusinessSettings } from '@so360/shell-context';
import { freightRatingService, type RatedLaneOutcome, type RateLaneInput } from '../../services/freightRatingService';
import { describeApiError } from '../../utils/apiErrorMessage';
import { FREIGHT_SHIPPING_METHOD_LABELS, optionsFrom } from '../../utils/contractModel';

interface FreightLineOption { id: string; label: string }

interface Props {
    open: boolean;
    quoteId: string;
    /** Freight lines of the quote that a rated lane may replace. */
    freightLines: FreightLineOption[];
    onClose: () => void;
    /** Called once rated lines were written, so the page reloads the quote. */
    onRated: () => void;
}

interface FormState {
    lineId: string;
    originLabel: string;
    originCountry: string;
    originCity: string;
    originPostal: string;
    destinationLabel: string;
    destinationCountry: string;
    destinationCity: string;
    destinationPostal: string;
    method: string;
    pieces: number | null;
    weight: number | null;
    volume: number | null;
}

const EMPTY: FormState = {
    lineId: '', originLabel: '', originCountry: '', originCity: '', originPostal: '',
    destinationLabel: '', destinationCountry: '', destinationCity: '', destinationPostal: '',
    method: '', pieces: null, weight: null, volume: null,
};

const NEW_LINES = '__new__';

const optional = (v: string) => (v.trim() ? v.trim() : undefined);

/** "Rate from card": one lane per run; the rated charges land on the quote as freight lines. */
export const RateFromCardModal: React.FC<Props> = ({ open, quoteId, freightLines, onClose, onRated }) => {
    const { settings } = useBusinessSettings();
    const [form, setForm] = useState<FormState>(EMPTY);
    const [submitted, setSubmitted] = useState(false);
    const [saving, setSaving] = useState(false);
    const [failure, setFailure] = useState<string | null>(null);
    const [outcome, setOutcome] = useState<RatedLaneOutcome | null>(null);

    const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));

    const reset = () => {
        setForm(EMPTY);
        setSubmitted(false);
        setFailure(null);
        setOutcome(null);
    };

    const close = () => {
        const wasRated = outcome?.status === 'rated';
        reset();
        onClose();
        if (wasRated) onRated();
    };

    const need = (value: string, message: string) => (submitted && !value.trim() ? message : undefined);
    const missingWeight = submitted && form.weight == null && form.volume == null ? 'Enter a weight or a volume' : undefined;

    const onRate = async () => {
        setSubmitted(true);
        const complete = form.originLabel.trim() && form.destinationLabel.trim() && form.originCountry.trim()
            && form.destinationCountry.trim() && form.method && (form.weight != null || form.volume != null);
        if (!complete) return;
        const lane: RateLaneInput = {
            ...(form.lineId && form.lineId !== NEW_LINES ? { line_id: form.lineId } : {}),
            origin_label: form.originLabel.trim(),
            destination_label: form.destinationLabel.trim(),
            origin: { country_code: form.originCountry.trim(), city: optional(form.originCity), postal_code: optional(form.originPostal) },
            destination: { country_code: form.destinationCountry.trim(), city: optional(form.destinationCity), postal_code: optional(form.destinationPostal) },
            shipping_method: form.method,
            ...(form.pieces != null ? { pieces: form.pieces } : {}),
            ...(form.weight != null ? { weight_kg: form.weight } : {}),
            ...(form.volume != null ? { volume_cbm: form.volume } : {}),
        };
        setSaving(true);
        setFailure(null);
        try {
            const res = await freightRatingService.rateFromCard(quoteId, [lane]);
            setOutcome(res.lanes[0] ?? null);
        } catch (e) {
            setFailure(describeApiError(e, 'Could not rate this lane'));
        } finally {
            setSaving(false);
        }
    };

    const rated = outcome?.status === 'rated';
    const lineOptions = [{ value: NEW_LINES, label: 'Add as new lines' }, ...freightLines.map((l) => ({ value: l.id, label: `Replace: ${l.label}` }))];

    return (
        <Modal
            open={open}
            onClose={close}
            dismissible={!saving}
            title="Rate from card"
            description="Prices this lane from the customer's rate card and adds the charges as freight lines."
            name="rate-from-card"
            footer={rated ? (
                <Button onClick={close}>Done</Button>
            ) : (
                <>
                    <Button variant="secondary" onClick={close} disabled={saving}>Cancel</Button>
                    <Button onClick={() => void onRate()} disabled={saving}>{saving ? 'Rating…' : 'Rate lane'}</Button>
                </>
            )}
        >
            <Stack gap="default">
                {failure && <Alert variant="error" title="Not rated">{failure}</Alert>}
                {outcome?.status === 'unrated' && (
                    <Alert variant="warning" title="No price from the card">
                        {outcome.reason ?? 'No rate card line matches this lane.'} The quote was not changed; price this lane manually.
                    </Alert>
                )}
                {rated && (
                    <Alert variant="success" title="Lane rated">
                        {outcome.subtotal != null ? `Subtotal ${formatCurrency(outcome.subtotal, outcome.currency ?? settings?.base_currency ?? 'USD', settings?.document_language || 'en-US')}` : 'Charges added to the quote.'}
                        {outcome.chargeable_weight_kg != null ? ` · chargeable weight ${outcome.chargeable_weight_kg} kg` : ''}
                    </Alert>
                )}
                {outcome?.warnings.map((w) => <Alert key={w} variant="warning" name={`rating-warning-${w}`}>{w}</Alert>)}
                {!rated && (
                    <Grid gap="md">
                        {freightLines.length > 0 && (
                            <GridItem span={{ md: 8, lg: 12 }}>
                                <Select
                                    label="Apply to" name="rate-line" options={lineOptions} value={form.lineId || NEW_LINES}
                                    onValueChange={(v) => set('lineId', v)}
                                />
                            </GridItem>
                        )}
                        <GridItem span={{ md: 4, lg: 6 }}>
                            <TextField label="Origin" name="rate-origin-label" required value={form.originLabel}
                                error={need(form.originLabel, 'Origin is required')}
                                onChange={(e: React.ChangeEvent<HTMLInputElement>) => set('originLabel', e.target.value)} />
                        </GridItem>
                        <GridItem span={{ md: 4, lg: 6 }}>
                            <TextField label="Destination" name="rate-destination-label" required value={form.destinationLabel}
                                error={need(form.destinationLabel, 'Destination is required')}
                                onChange={(e: React.ChangeEvent<HTMLInputElement>) => set('destinationLabel', e.target.value)} />
                        </GridItem>
                        <GridItem span={{ md: 4, lg: 4 }}>
                            <TextField label="Origin country" name="rate-origin-country" required hint="ISO code, e.g. AE" value={form.originCountry}
                                error={need(form.originCountry, 'Required')}
                                onChange={(e: React.ChangeEvent<HTMLInputElement>) => set('originCountry', e.target.value.toUpperCase())} />
                        </GridItem>
                        <GridItem span={{ md: 4, lg: 4 }}>
                            <TextField label="Origin city" name="rate-origin-city" value={form.originCity}
                                onChange={(e: React.ChangeEvent<HTMLInputElement>) => set('originCity', e.target.value)} />
                        </GridItem>
                        <GridItem span={{ md: 4, lg: 4 }}>
                            <TextField label="Origin postcode" name="rate-origin-postal" value={form.originPostal}
                                onChange={(e: React.ChangeEvent<HTMLInputElement>) => set('originPostal', e.target.value)} />
                        </GridItem>
                        <GridItem span={{ md: 4, lg: 4 }}>
                            <TextField label="Destination country" name="rate-destination-country" required hint="ISO code, e.g. IN" value={form.destinationCountry}
                                error={need(form.destinationCountry, 'Required')}
                                onChange={(e: React.ChangeEvent<HTMLInputElement>) => set('destinationCountry', e.target.value.toUpperCase())} />
                        </GridItem>
                        <GridItem span={{ md: 4, lg: 4 }}>
                            <TextField label="Destination city" name="rate-destination-city" value={form.destinationCity}
                                onChange={(e: React.ChangeEvent<HTMLInputElement>) => set('destinationCity', e.target.value)} />
                        </GridItem>
                        <GridItem span={{ md: 4, lg: 4 }}>
                            <TextField label="Destination postcode" name="rate-destination-postal" value={form.destinationPostal}
                                onChange={(e: React.ChangeEvent<HTMLInputElement>) => set('destinationPostal', e.target.value)} />
                        </GridItem>
                        <GridItem span={{ md: 4, lg: 6 }}>
                            <Select label="Mode" name="rate-method" required placeholder="Select mode" value={form.method}
                                options={optionsFrom(FREIGHT_SHIPPING_METHOD_LABELS)}
                                error={need(form.method, 'Mode is required')}
                                onValueChange={(v) => set('method', v)} />
                        </GridItem>
                        <GridItem span={{ md: 4, lg: 6 }}>
                            <NumberInput label="Pieces" name="rate-pieces" min={1} value={form.pieces} onChange={(n) => set('pieces', n)} />
                        </GridItem>
                        <GridItem span={{ md: 4, lg: 6 }}>
                            <NumberInput label="Weight (kg)" name="rate-weight" min={0} value={form.weight}
                                error={missingWeight} onChange={(n) => set('weight', n)} />
                        </GridItem>
                        <GridItem span={{ md: 4, lg: 6 }}>
                            <NumberInput label="Volume (cbm)" name="rate-volume" min={0} value={form.volume}
                                error={missingWeight} onChange={(n) => set('volume', n)} />
                        </GridItem>
                    </Grid>
                )}
            </Stack>
        </Modal>
    );
};

export default RateFromCardModal;
