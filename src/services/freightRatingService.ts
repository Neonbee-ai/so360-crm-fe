import { crmApiClient } from './crmService';

export interface RateAddressInput {
    country_code: string;
    city?: string;
    postal_code?: string;
}

export interface RateLaneInput {
    line_id?: string;
    origin_label: string;
    destination_label: string;
    origin: RateAddressInput;
    destination: RateAddressInput;
    shipping_method: string;
    pieces?: number;
    weight_kg?: number;
    volume_cbm?: number;
}

export interface RatedLaneOutcome {
    index: number;
    line_id: string | null;
    status: 'rated' | 'unrated';
    reason_code?: string;
    reason?: string;
    currency: string | null;
    chargeable_weight_kg: number | null;
    subtotal: number | null;
    warnings: string[];
}

/** crm-be `POST quotes/:id/lines/rate-from-card` (logistics W2.4). */
export const freightRatingService = {
    rateFromCard: async (quoteId: string, lines: RateLaneInput[]): Promise<{ lanes: RatedLaneOutcome[] }> =>
        crmApiClient.post<{ lanes: RatedLaneOutcome[] }>(`/quotes/${quoteId}/lines/rate-from-card`, { lines }),
};
