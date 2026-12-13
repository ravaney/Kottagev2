import { ArrowForward } from '@mui/icons-material';
import { Box, Button, Container, Typography } from '@mui/material';
import { Link } from 'react-router-dom';
import { COLLECTION_ARTWORK, COLLECTION_PATH } from '../../utils/collection';
import { analyticsService } from '../../services/analyticsService';
import { CollectionStar } from './CollectionBadge';

export default function CollectionPromoSection({ landing = false }: { landing?: boolean }) {
  return <Box component="section" id={landing ? undefined : 'collection'} tabIndex={-1} aria-labelledby={landing ? 'collection-heading' : 'collection-promo-heading'}
    sx={{ py: { xs: 4, md: 5 }, bgcolor: 'background.paper' }}>
    <Container maxWidth="xl">
      <Box sx={theme => ({ maxWidth: 1180, mx: 'auto', display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '1.2fr 1fr' },
        alignItems: 'center', gap: { xs: 1, md: 4 }, px: { xs: 3, sm: 4, md: 6 }, py: { xs: 3, md: 2 },
        borderRadius: 5, bgcolor: theme.palette.mode === 'dark' ? '#142c37' : '#FDFBF7',
        border: '1px solid', borderColor: theme.palette.mode === 'dark' ? '#98d4eb30' : '#01578315',
        minHeight: { md: 340 }, overflow: 'hidden', fontFamily: '"League Spartan", "Segoe UI", sans-serif',
      })}>
        <Box sx={{ py: { md: 2 }, minWidth: 0 }}>
          <Typography variant="overline" sx={theme => ({ display: 'flex', alignItems: 'center', gap: 1,
            fontFamily: 'inherit', fontSize: '.7rem', fontWeight: 700, letterSpacing: '.13em', mb: 1.5,
            color: theme.palette.mode === 'dark' ? '#98D4EB' : '#015783', '& svg': { fontSize: 19, color: '#c91e78' } })}>
            <CollectionStar /> THE BLU KOTTAGE COLLECTION
          </Typography>
          <Typography id={landing ? 'collection-heading' : 'collection-promo-heading'} component={landing ? 'h1' : 'h2'}
            sx={theme => ({ fontFamily: 'inherit', fontSize: { xs: '2rem', sm: '2.5rem', md: '2.65rem' }, fontWeight: 700,
              lineHeight: 1.12, letterSpacing: '-.035em', maxWidth: 440, mb: 2,
              color: theme.palette.mode === 'dark' ? '#e3f6ff' : '#015783' })}>
            Our properties.<br />Your island escape.
          </Typography>
          <Typography sx={{ color: 'text.secondary', fontFamily: 'inherit', lineHeight: 1.7, maxWidth: 430, mb: 3 }}>
            Discover our signature collection of properties, exclusively owned and operated by Blu Kottage.
          </Typography>
          {landing ? <Button component="a" href="#collection-stays" variant="contained" endIcon={<ArrowForward />}>Explore our stays</Button>
            : <Button component={Link} to={COLLECTION_PATH} variant="contained" endIcon={<ArrowForward />}
              onClick={() => analyticsService.trackCollectionEntry('promo')}>Discover Collection</Button>}
        </Box>
        <Box component="img" src={COLLECTION_ARTWORK} alt="" width={1280} height={1280}
          loading={landing ? 'eager' : 'lazy'} decoding="async"
          sx={{ display: 'block', width: '100%', height: { xs: 240, sm: 280, md: 310 }, maxWidth: 440, mx: 'auto',
            objectFit: 'contain', pointerEvents: 'none' }} />
      </Box>
    </Container>
  </Box>;
}
