import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Card, EmptyState } from '@so360/design-system';
import { useShellBridge } from '@so360/shell-context';
import { crmService } from '../../services/crmService';

/**
 * Customer 360 panels — rendered inside the customer Overview tab (and on
 * /crm/customers/:id/360).
 *
 * Deliberately carries **no identity header**: the record page already shows
 * name, email, phone, status and source. Duplicating it put a second header in
 * the middle of the page.
 *
 * Built from Comb v1.1 components (Card / Button / EmptyState) only — no
 * hand-written panel chrome.
 *
 * Data comes from GET /customers/:id/360, which composes it by id from the
 * module that owns each slice. A panel renders only when the user holds the
 * permission the API declares for it.
 */
type Panel = { available?: boolean; reason?: string; [k: string]: any };
type Payload = { panels: Record<string, Panel> };

const currency = (n: number) =>
  new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(n || 0);

export function Customer360Panels({ customerId }: { customerId: string }) {
  const navigate = useNavigate();
  const shell = useShellBridge();
  const [data, setData] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(true);

  const can = useMemo(
    () => (perms?: string[]) => {
      if (!perms?.length) return true;
      if (!shell) return false;
      return perms.some((p) => shell.hasPermission?.(p) ?? false);
    },
    [shell],
  );

  useEffect(() => {
    const fetcher = (crmService as unknown as { getCustomer360?: (id: string) => Promise<Payload> })
      .getCustomer360;
    if (!customerId || typeof fetcher !== 'function') {
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    fetcher(customerId)
      .then((res) => { if (alive) setData(res); })
      .catch(() => { if (alive) setData(null); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [customerId]);

  if (loading || !data) return null;

  const p = data.panels ?? {};
  const sf = p.storefront as any;
  const rows = (list: any[] | undefined) => list ?? [];

  const metrics = [
    { label: 'Orders', value: sf?.orders?.count ?? '—' },
    { label: 'Wishlist', value: sf?.wishlist?.count ?? '—' },
    { label: 'Abandoned cart', value: sf?.carts ? currency(sf.carts.abandoned_value) : '—' },
  ];

  return (
    <div className="flex flex-col gap-nb-3">
      <Card title="Commerce activity">
        <div className="grid grid-cols-2 gap-nb-3 md:grid-cols-4">
          {metrics.map((m) => (
            <div key={m.label}>
              <p className="text-xs text-fg-subtle">{m.label}</p>
              <p className="text-lg font-semibold text-fg">{m.value}</p>
            </div>
          ))}
        </div>
      </Card>

      {sf?.available !== false && sf?.orders && sf.orders.available !== false && can(sf.orders.permissions) && (
        <Card title="Orders">
          {rows(sf?.orders?.recent).length === 0 ? (
            <EmptyState title="No orders yet" description="Daily Store orders for this customer (online, POS and other channels) will appear here." />
          ) : (
            <ul className="flex flex-col gap-nb-2">
              {rows(sf?.orders?.recent).map((o: any) => (
                <li key={o.id} className="flex items-center justify-between text-sm">
                  <span className="text-fg">{o.order_number || 'Order'}</span>
                  <span className="text-fg-muted">{o.status} · {currency(o.total)}</span>
                </li>
              ))}
            </ul>
          )}
          <Button variant="ghost" onClick={() => navigate(sf.orders.deep_link)}>All orders</Button>
        </Card>
      )}

      {sf?.available !== false && sf?.wishlist && can(sf.wishlist.permissions) && (
        <Card title="Wishlist">
          <p className="text-sm text-fg">
            {sf?.wishlist?.available === false
              ? 'Wishlist unavailable'
              : `${sf?.wishlist?.count ?? 0} ${sf?.wishlist?.count === 1 ? 'product' : 'products'} saved`}
          </p>
          <Button variant="ghost" onClick={() => navigate(sf.wishlist.deep_link)}>Open wishlist</Button>
        </Card>
      )}

      {sf?.available !== false && sf?.carts && can(sf.carts.permissions) && (
        <Card title="Cart">
          <p className="text-sm text-fg">
            {sf.carts?.open ?? 0} active · {sf.carts?.abandoned ?? 0} abandoned
          </p>
          <p className="text-sm text-fg-muted">
            Abandoned value {currency(sf.carts?.abandoned_value)}
          </p>
          <Button variant="ghost" onClick={() => navigate(sf.carts.deep_link)}>Open carts</Button>
        </Card>
      )}

      {sf?.available !== false && sf?.sessions && can(sf.sessions.permissions) && (
        <Card title="Where they travelled">
          {rows(sf?.sessions?.sessions).length === 0 ? (
            <EmptyState title="No tracked sessions" description="Browsing sessions appear once the visitor is identified." />
          ) : (
            <ul className="flex flex-col gap-nb-2">
              {rows(sf?.sessions?.sessions).map((s: any) => (
                <li key={s.session_id} className="flex items-center justify-between text-sm">
                  <span className="text-fg">{s.landing_path || '/'}</span>
                  <span className="text-fg-muted">{s.pageviews} views</span>
                </li>
              ))}
            </ul>
          )}
          <Button variant="ghost" onClick={() => navigate(sf.sessions.deep_link)}>Open analytics</Button>
        </Card>
      )}

      {sf?.available === false && (
        <Card title="Storefront">
          <EmptyState title="No storefront account" description={sf?.reason || 'This customer has no storefront link.'} />
        </Card>
      )}
    </div>
  );
}
