import { ArrowForward } from '@mui/icons-material';
import { Box, Button, Container, Typography } from '@mui/material';
import { Link } from 'react-router-dom';
import { CompassIcon, MusicIcon, PartyIcon, FoodDrinkIcon, CultureIcon, WellnessIcon, FamilyIcon, BusinessIcon } from '../../icons/travel-icons/src';
import { discoveryCategories } from './eventBrowse';
import type { DiscoveryUpdate } from './EventDiscoverySearch';
import websiteContent from '../../mockData/publicWebsiteContent.json';

const icons = { all: CompassIcon, music: MusicIcon, nightlife: PartyIcon, food: FoodDrinkIcon, culture: CultureIcon, wellness: WellnessIcon, family: FamilyIcon, business: BusinessIcon };

export function EventCategoryBar({ selected, update, reveal }: { selected: string; update: DiscoveryUpdate; reveal: () => void }) {
  return <Container maxWidth="xl"><nav className="ed-category-bar" aria-label="Event categories">
    {discoveryCategories.map(category => {
      const Icon = icons[category.key];
      return <button type="button" key={category.key} aria-pressed={selected === category.key} onClick={() => { update({ category: category.key }); reveal(); }}>
        <Icon size={31} color="#007BA7" /><span>{category.label}</span>
      </button>;
    })}
  </nav></Container>;
}

export function EventDestinations({ update, reveal }: { update: DiscoveryUpdate; reveal: () => void }) {
  return <Box component="section" className="ed-section ed-destinations" aria-labelledby="event-destinations-heading">
    <Container maxWidth="xl"><div className="events-content-width">
      <div className="ed-section-heading"><div><Typography className="events-eyebrow">FIND YOUR CORNER OF THE ISLAND</Typography>
        <Typography component="h2" id="event-destinations-heading">Explore by destination</Typography></div>
        <Button component={Link} to="/explore" endIcon={<ArrowForward />}>View all destinations</Button></div>
      <div className="ed-destination-grid">
        {websiteContent.home.regions.map(region => <button type="button" key={region.title} className="ed-destination-tile"
          onClick={() => { update({ location: region.title }); reveal(); }}>
          <img src={region.image} alt="" width={600} height={340} loading="lazy" />
          <span>{region.title}<ArrowForward fontSize="small" /></span>
        </button>)}
      </div>
    </div></Container>
  </Box>;
}

export function EventRelatedStays({ location }: { location: string }) {
  const path = location ? `/search?location=${encodeURIComponent(location)}` : '/search';
  return <Box component="section" className="ed-section" aria-labelledby="event-stays-heading">
    <Container maxWidth="xl"><div className="events-content-width ed-related-stays">
      <div><Typography className="events-eyebrow">STAY FOR MORE THAN THE MOMENT</Typography>
        <Typography component="h2" id="event-stays-heading">Make a trip out of it.</Typography>
        <Typography>Attending an event? Find a beautiful place to stay, from beachfront villas to stylish city escapes across Jamaica.</Typography>
        <Button component={Link} to={path} variant="contained" endIcon={<ArrowForward />}>Explore stays near events</Button>
      </div>
      <img src="/Port_antonio2.jpg" alt="" width={680} height={420} loading="lazy" />
    </div></Container>
  </Box>;
}
