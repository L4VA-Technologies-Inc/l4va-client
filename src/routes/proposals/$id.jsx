import { createFileRoute, useParams, Navigate, Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';

import { ProposalInfo } from '@/components/vault-profile/ProposalInfo';
import { useGovernanceProposal } from '@/services/api/queries';

function ProposalComponent() {
  const id = useParams({
    from: '/proposals/$id',
    select: params => params.id,
  });
  // Same query as ProposalInfo, so it is served from cache. A link opened in a new tab has no history,
  // so the back link goes to the proposal's vault instead of the previous page.
  const { data: response } = useGovernanceProposal(id);
  const vault = response?.data?.proposal?.vault;

  if (!id) {
    return <Navigate replace to="/" />;
  }

  return (
    <div className="container mx-auto px-4 py-8">
      {vault?.id ? (
        <Link
          to="/vaults/$id"
          params={{ id: vault.id }}
          search={{ tab: 'Governance' }}
          className="inline-flex items-center gap-1 text-orange-500 hover:text-orange-400 transition-colors mb-6 text-lg"
        >
          <ArrowLeft className="w-4 h-4" /> Back to {vault.name || 'vault'}
        </Link>
      ) : (
        <div className="h-7 mb-6" />
      )}
      <ProposalInfo proposalId={id} />
    </div>
  );
}

export const Route = createFileRoute('/proposals/$id')({
  component: ProposalComponent,
});
