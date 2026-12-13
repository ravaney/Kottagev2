import { ArrowForward, CheckCircleOutline, EventOutlined, LaptopMacOutlined, SearchOutlined, TuneOutlined, WbSunnyOutlined } from '@mui/icons-material';
import { Box, Button, Container, Typography } from '@mui/material';
import { Link } from 'react-router-dom';
import websiteContent from '../../mockData/publicWebsiteContent.json';

export function HomeDestinations() {
  return <Box component="section" id="destinations" tabIndex={-1} aria-labelledby="home-destinations-title" className="home-destinations home-anchor">
    <Container maxWidth="xl"><div className="home-content-width">
      <div className="home-section-heading">
        <div><Typography className="home-eyebrow">A DIFFERENT SIDE OF THE ISLAND</Typography>
          <Typography component="h2" id="home-destinations-title" className="home-display-title">Where will Jamaica take you?</Typography>
          <Typography className="home-section-description">Coastal mornings, mountain air, or a weekend in the heart of it all.</Typography></div>
        <Button component={Link} to="/explore" endIcon={<ArrowForward />}>Explore the island</Button>
      </div>
      <div className="home-destination-grid">
        {websiteContent.home.regions.map(region => <Link className="home-destination-card" to={`/search?location=${encodeURIComponent(region.title)}`} key={region.title}>
          <img src={region.image} alt="" width={600} height={700} loading="lazy" decoding="async" />
          <div className="home-destination-copy"><span>DISCOVER</span><h3>{region.title}</h3><p>{region.body}</p>
            <span className="home-destination-link">Find your stay <ArrowForward fontSize="small" /></span></div>
        </Link>)}
      </div>
    </div></Container>
  </Box>;
}

const planningSteps = [
  { number: '01', icon: SearchOutlined, title: 'Find your kind of place', body: 'Start with a destination, your travel dates, and who’s coming along.' },
  { number: '02', icon: TuneOutlined, title: 'Make it your own', body: 'Compare rooms, amenities, and the little details that matter to your stay.' },
  { number: '03', icon: WbSunnyOutlined, title: 'Let the island do the rest', body: 'Choose your stay, review your booking, and start looking forward to Jamaica.' },
];

export function HomePlanning() {
  return <Box component="section" id="plan-your-stay" tabIndex={-1} aria-labelledby="home-planning-title" className="home-planning home-anchor">
    <Container maxWidth="xl"><div className="home-content-width">
      <div className="home-section-heading">
        <div><Typography className="home-eyebrow">LESS GUESSWORK. MORE GETAWAY.</Typography>
          <Typography component="h2" id="home-planning-title" className="home-display-title">Your next escape, made simple.</Typography>
          <Typography className="home-section-description">From that first spark of an idea to a place that feels right.</Typography></div>
      </div>
      <div className="home-planning-steps">
        {planningSteps.map(({ number, icon: Icon, title, body }) => <article className="home-planning-step" key={number}>
          <div className="home-step-top"><span className="home-step-icon"><Icon /></span><span className="home-step-number">{number}</span></div>
          <h3>{title}</h3><p>{body}</p>
        </article>)}
      </div>
      <div className="home-travel-paths">
        <Link to="/nomad-network" className="home-travel-path home-travel-path-nomad">
          <span className="home-travel-path-icon"><LaptopMacOutlined /></span><div><span>STAY A LITTLE LONGER</span><h3>Bring your work. Find your balance.</h3><p>Discover Nomad Verified stays with the workspace details you need.</p></div><ArrowForward />
        </Link>
        <Link to="/Events" className="home-travel-path home-travel-path-events">
          <span className="home-travel-path-icon"><EventOutlined /></span><div><span>MAKE A TRIP OF IT</span><h3>A stay worth planning around.</h3><p>See what’s happening across Jamaica and find your next reason to go.</p></div><ArrowForward />
        </Link>
      </div>
      <div className="home-closing-cta">
        <div><Typography className="home-eyebrow">YOUR NEXT CHAPTER, ISLAND EDITION</Typography>
          <Typography component="h2">A little planning.<br />A lot of Jamaica.</Typography>
          <Typography>Find a place to settle in, then make the island your own.</Typography>
          <div className="home-closing-details"><CheckCircleOutline fontSize="small" /> Stays, rooms, and the details that matter.</div>
        </div>
        <Button component={Link} to="/search" variant="contained" size="large" endIcon={<ArrowForward />}>Find my island stay</Button>
      </div>
    </div></Container>
  </Box>;
}
