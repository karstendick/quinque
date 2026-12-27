import { CopyLink } from './CopyLink';
import { type Deal, dealUrl } from './dealLink';

export function CopyDealLink({ deal }: { deal: Deal }) {
  return <CopyLink url={dealUrl(deal)} to="deal" />;
}
