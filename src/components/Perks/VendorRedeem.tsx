import React from 'react';
import { Alert, Box, Button, Chip, Skeleton } from '@mui/material';
import {
  ArrowForward,
  CheckCircleOutline,
  ErrorOutlineOutlined,
  EventBusyOutlined,
  LockOutlined,
  StorefrontOutlined,
} from '@mui/icons-material';
import { Link as RouterLink, useLocation, useParams } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import { useAuth } from '../../hooks/useAuth';
import { isMockApiEnabled } from '../../mockApi/config';
import {
  findMockPerkByToken,
  redeemMockPerkByToken,
  ResolvedPerk,
} from '../../mockApi/partnerOffers';
import { MOCK_ADMIN_UID } from '../../mockApi/session';
import './VendorRedeem.css';

const formatDay = (value?: string) => {
  if (!value) {
    return '';
  }
  try {
    return format(parseISO(value), 'EEE, MMM d, yyyy');
  } catch {
    return value;
  }
};

const formatTime = (value?: string) => {
  if (!value) {
    return '';
  }
  try {
    return format(parseISO(value), 'h:mm a');
  } catch {
    return '';
  }
};

export default function VendorRedeem() {
  const { token = '' } = useParams();
  const location = useLocation();
  const { firebaseUser } = useAuth();
  const mockMode = isMockApiEnabled();
  const [resolved, setResolved] = React.useState<ResolvedPerk | null>(null);
  const [ready, setReady] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [justRedeemed, setJustRedeemed] = React.useState(false);

  const refresh = React.useCallback(() => {
    setResolved(mockMode ? findMockPerkByToken(token) : null);
    setReady(true);
  }, [mockMode, token]);

  React.useEffect(() => {
    refresh();
  }, [refresh]);

  const vendor = resolved
    ? {
        vendorId: resolved.offer.partnerId,
        vendorName: resolved.offer.partnerName,
      }
    : null;

  const confirm = async () => {
    if (!vendor) {
      return;
    }
    setBusy(true);
    setError('');
    try {
      await redeemMockPerkByToken(token, vendor);
      setJustRedeemed(true);
      refresh();
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'This perk could not be redeemed.'
      );
      refresh();
    } finally {
      setBusy(false);
    }
  };

  if (!ready) {
    return (
      <Box className="vr-page">
        <Skeleton variant="rounded" height={280} />
      </Box>
    );
  }

  if (!mockMode) {
    return (
      <Box className="vr-page">
        <section className="vr-card vr-card-empty">
          <span className="vr-empty-icon" aria-hidden="true">
            <LockOutlined />
          </span>
          <h1>Vendor redemption is not live yet</h1>
          <p>
            Partner accounts are still being set up. Perk scans will be accepted
            here once your venue has an account.
          </p>
          <Button component={RouterLink} to="/" className="vr-secondary">
            Back to Blue Kottage
          </Button>
        </section>
      </Box>
    );
  }

  if (!resolved) {
    return (
      <Box className="vr-page">
        <section className="vr-card vr-card-empty">
          <span className="vr-empty-icon" aria-hidden="true">
            <ErrorOutlineOutlined />
          </span>
          <h1>This perk code is not recognised</h1>
          <p>
            The code may have been reissued. Ask the guest to reopen the perk in
            their Blue Kottage wallet and scan the fresh QR.
          </p>
          <Button component={RouterLink} to="/Events" className="vr-secondary">
            Go to Island Buzz
          </Button>
        </section>
      </Box>
    );
  }

  const { offer, claim, state } = resolved;
  const redeemed = state === 'redeemed';

  if (!firebaseUser) {
    return (
      <Box className="vr-page">
        <section className="vr-card">
          <header className="vr-head">
            <span className="vr-eyebrow">Partner check</span>
            <h1>{offer.partnerName}</h1>
            <p>{offer.title}</p>
          </header>
          <div className="vr-panel">
            <span className="vr-panel-icon" aria-hidden="true">
              <LockOutlined />
            </span>
            <h2>Sign in to accept this perk</h2>
            <p>
              Only a registered partner account can redeem a perk. Sign in as a
              venue team member to continue.
            </p>
            <Button
              component={RouterLink}
              to="/Login"
              state={{ from: { pathname: location.pathname } }}
              className="vr-primary"
              endIcon={<ArrowForward />}
            >
              Sign in
            </Button>
          </div>
        </section>
      </Box>
    );
  }

  return (
    <Box className="vr-page">
      <section className="vr-card">
        <header className="vr-head">
          <span className="vr-eyebrow">Partner check</span>
          <h1>{offer.partnerName}</h1>
          <p>{offer.title}</p>
        </header>

        <dl className="vr-facts">
          <div>
            <dt>Perk holder</dt>
            <dd>
              {claim.userId === MOCK_ADMIN_UID
                ? 'Demo account'
                : 'Blue Kottage guest'}
            </dd>
          </div>
          <div>
            <dt>Claimed</dt>
            <dd>{formatDay(claim.claimedAt)}</dd>
          </div>
          <div>
            <dt>Valid to</dt>
            <dd>{formatDay(offer.validTo)}</dd>
          </div>
          <div>
            <dt>Location</dt>
            <dd>
              {offer.city}, {offer.parish}
            </dd>
          </div>
        </dl>

        <ul className="vr-terms">
          {offer.terms.map(term => (
            <li key={term}>{term}</li>
          ))}
        </ul>

        {justRedeemed ? (
          <div className="vr-result" data-tone="success">
            <CheckCircleOutline />
            <h2>Perk accepted</h2>
            <p>
              {offer.title} redeemed for the guest at{' '}
              {formatTime(claim.redeemedAt) || 'now'}. This code cannot be used
              again.
            </p>
          </div>
        ) : redeemed ? (
          <div className="vr-result" data-tone="used">
            <EventBusyOutlined />
            <h2>Already redeemed</h2>
            <p>
              This perk was accepted on {formatDay(claim.redeemedAt)}
              {claim.redeemedBy?.vendorName
                ? ` by ${claim.redeemedBy.vendorName}`
                : ''}
              . Ask the guest to claim a new perk.
            </p>
          </div>
        ) : state === 'expired' ? (
          <div className="vr-result" data-tone="expired">
            <EventBusyOutlined />
            <h2>This perk has expired</h2>
            <p>
              It closed on {formatDay(offer.validTo)} and cannot be accepted.
            </p>
          </div>
        ) : (
          <div className="vr-panel">
            <Chip
              className="vr-status"
              icon={<StorefrontOutlined />}
              label={`Signed in as ${offer.partnerName} · demo partner`}
            />
            <h2>Accept this perk?</h2>
            <p>
              Confirm only after the guest is with you. Redemption is single use
              and is recorded against this venue.
            </p>
            <Button
              className="vr-primary"
              onClick={() => void confirm()}
              disabled={busy}
            >
              {busy ? 'Accepting…' : 'Accept perk'}
            </Button>
          </div>
        )}

        {error && (
          <Alert severity="warning" onClose={() => setError('')}>
            {error}
          </Alert>
        )}
      </section>
    </Box>
  );
}
