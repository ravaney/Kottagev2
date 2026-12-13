import { ArrowForward } from '@mui/icons-material';
import { Alert, Box, Button, Container, Skeleton, Typography } from '@mui/material';
import { Link } from 'react-router-dom';
import { usePopularProperties } from '../../../hooks/usePropertySearch';
import { ShowcasePropertiesSimple } from './ShowcasePropertiesSimple';

export default function PopularKottages() {
  const { data: properties = [], isPending, isError, refetch } = usePopularProperties(3);
  return <Box component="section" id="content-section" tabIndex={-1} aria-labelledby="popular-stays-title" className="home-popular home-anchor">
    <Container maxWidth="xl"><div className="home-content-width">
      <div className="home-section-heading">
        <div><Typography className="home-eyebrow">STAYS PEOPLE LOVE</Typography>
          <Typography component="h2" id="popular-stays-title" className="home-display-title">Find somewhere you’ll love coming back to.</Typography>
          <Typography className="home-section-description">A few places to start your search, from coastal escapes to quieter corners of the island.</Typography></div>
        <Button component={Link} to="/search" endIcon={<ArrowForward />}>Explore all stays</Button>
      </div>
      {isPending ? <Box className="home-stay-mosaic home-stay-mosaic-3" aria-label="Loading popular stays">
        {[0, 1, 2].map(key => <Skeleton key={key} variant="rounded" height="100%" sx={{ minHeight: 260 }} />)}
      </Box> : isError ? <Alert severity="warning" action={<Button color="inherit" onClick={() => void refetch()}>Retry</Button>}>
        We couldn’t load these stays. Please try again.
      </Alert> : !properties.length ? <Box className="home-empty-stays"><Typography variant="h6">More island stays are on the way.</Typography>
        <Typography color="text.secondary" sx={{ mt: 1, mb: 2 }}>Explore the island while we get things ready.</Typography>
        <Button component={Link} to="/explore" variant="outlined">Discover Jamaica</Button>
      </Box> : <div className={`home-stay-mosaic home-stay-mosaic-${properties.length}`}>
        {properties.map(property => <ShowcasePropertiesSimple key={property.key} kottage={property} />)}
      </div>}
    </div></Container>
  </Box>;
}
