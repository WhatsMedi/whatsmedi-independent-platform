import { PharmacyOrdersPage } from '@/whatsmedi/pharmacy/orders-page';
export function SeekerPharmacyRefillReorder(props: {
  mode: 'REFILL' | 'REORDER';
  orderId?: string;
}) {
  return <PharmacyOrdersPage key={props.orderId ?? props.mode} {...props} />;
}
