import { ArrowForward, ImageOutlined, LocationOnOutlined, StarRounded } from '@mui/icons-material';
import { Link } from 'react-router-dom';
import type { KottageWithId } from '../../../hooks/usePropertySearch';
import { isCollectionProperty } from '../../../utils/collection';
import CollectionBadge from '../../Collection/CollectionBadge';

export const ShowcasePropertiesSimple = ({ kottage }: { kottage: KottageWithId }) => {
  const prices = (kottage.roomTypes || []).filter(room => room.listStatus === 'listed')
    .map(room => room.pricePerNight).filter(price => Number.isFinite(price) && price > 0);
  const location = [kottage.address?.city, kottage.address?.state].filter(Boolean).filter((value, index, values) => values.indexOf(value) === index).join(', ') || 'Jamaica';
  return <Link className="home-stay-card" to={`/Kottages/${encodeURIComponent(kottage.key)}`} state={{ kottage }}>
    {kottage.images?.[0] ? <img src={kottage.images[0]} alt="" loading="lazy" decoding="async" />
      : <span className="home-stay-no-photo"><ImageOutlined /><span>View property details</span></span>}
    <div className="home-stay-topline">
      {isCollectionProperty(kottage) ? <CollectionBadge /> : <span className="home-stay-tag">ISLAND STAY</span>}
      {Number.isFinite(kottage.rating) && kottage.rating > 0 && <span className="home-stay-rating"><StarRounded />{kottage.rating.toFixed(1)}</span>}
    </div>
    <div className="home-stay-copy">
      <span className="home-stay-location"><LocationOnOutlined />{location}</span>
      <h3>{kottage.name}</h3>
      {kottage.highlights?.length ? <p>{kottage.highlights.slice(0, 3).join(' · ')}</p> : null}
      <div className="home-stay-bottom"><span>{prices.length ? <>From <strong>${Math.min(...prices).toLocaleString()}</strong><small> / night</small></> : 'View room availability'}</span>
        <span className="home-stay-arrow" aria-hidden="true"><ArrowForward /></span></div>
    </div>
  </Link>;
};
