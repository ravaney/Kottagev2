import { ArrowForward } from '@mui/icons-material';
import { Alert, Box, Button, Container, Skeleton, Stack, Typography } from '@mui/material';
import { Link, useNavigate } from 'react-router-dom';
import { useCollectionProperties } from '../../hooks/useCollectionProperties';
import { COLLECTION_PATH } from '../../utils/collection';
import { analyticsService } from '../../services/analyticsService';
import { PropertyCardFull } from '../Property/PropertyCardFull';

export default function CollectionProperties({ featured = false }: { featured?: boolean }) {
  const { data: properties = [], isPending, isError, refetch } = useCollectionProperties();
  const navigate = useNavigate();
  // The homepage never advertises unverified or placeholder inventory.
  if (featured && (isPending || isError || !properties.length)) return null;
  const visible = featured ? properties.slice(0, 3) : properties;
  return <Box component="section" id={featured ? 'featured-collection' : 'collection-stays'}
    aria-labelledby={featured ? 'featured-collection-heading' : 'collection-stays-heading'}
    sx={{ py: { xs: 4, md: 6 }, bgcolor: 'background.paper', scrollMarginTop: 90 }}>
    <Container maxWidth="xl"><Box sx={{ maxWidth: 1180, mx: 'auto' }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} alignItems={{ xs: 'flex-start', sm: 'center' }} justifyContent="space-between" gap={2} sx={{ mb: 3 }}>
        <Box><Typography component="h2" variant="h4" id={featured ? 'featured-collection-heading' : 'collection-stays-heading'}
          sx={{ fontFamily: '"League Spartan", "Segoe UI", sans-serif', fontWeight: 700 }}>The Blu Kottage Collection</Typography>
          <Typography color="text.secondary" sx={{ mt: 1 }}>Owned by us. Designed around you.</Typography></Box>
        {featured && <Button component={Link} to={COLLECTION_PATH} endIcon={<ArrowForward />}
          onClick={() => analyticsService.trackCollectionEntry('featured')}>View all</Button>}
      </Stack>
      {isPending ? <Box aria-label="Loading Collection properties" sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3, minmax(0, 1fr))' }, gap: 3 }}>
        {[0, 1, 2].map(key => <Skeleton key={key} variant="rounded" height={330} />)}
      </Box> : isError ? <Alert severity="warning" action={<Button color="inherit" onClick={() => void refetch()}>Retry</Button>}>
        We couldn’t load our Collection stays. Please try again.
      </Alert> : !visible.length ? <Box sx={{ textAlign: 'center', py: 6, px: 2, bgcolor: 'action.hover', borderRadius: 3 }}>
        <Typography variant="h6" sx={{ mb: 1 }}>Our Collection stays are not available to book just yet.</Typography>
        <Typography color="text.secondary" sx={{ mb: 3 }}>Please check back for properties owned and operated by Blu Kottage.</Typography>
        <Button component={Link} to="/search" variant="outlined">Explore all stays</Button>
      </Box> : <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))', md: 'repeat(3, minmax(0, 1fr))' }, gap: 3 }}>
        {visible.map(property => <PropertyCardFull key={property.key} kottage={property}
          handlePropertyClick={item => navigate(`/Kottages/${encodeURIComponent(item.key)}`, { state: { kottage: item, source: 'collection' } })} />)}
      </Box>}
    </Box></Container>
  </Box>;
}
