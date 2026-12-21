import Image from "next/image";
import portrait from "../../mobile/assets/halo.png";
import {
  ArrowRight,
  Bell,
  CalendarDays,
  Check,
  ChevronDown,
  Heart,
  LayoutGrid,
  MapPin,
  Search,
  Scissors,
  Users,
  Wifi,
} from "lucide-react";

export function Phone({ priority = false }: { priority?: boolean }) {
  return (
    <div className="phone">
      <div className="screen">
        <div className="phoneTop">
          <b>9:41</b>
          <i />
          <Wifi size={13} />
        </div>
        <div className="line">
          <span>
            <MapPin /> Bengaluru <ChevronDown />
          </span>
          <Bell />
        </div>
        <strong>Find your salon</strong>
        <div className="fakeSearch">
          <Search /> Salon or service
        </div>
        <div className="cover">
          <Image src={portrait} alt="" sizes="300px" priority={priority} fill />
          <span>
            Hair
            <br />
            studio
          </span>
        </div>
        <div className="line">
          <b>Salons near you</b>
          <ArrowRight />
        </div>
        <div className="salonPhoto">
          <Image alt="" src="/studio.webp" fill sizes="260px" />
          <Heart />
        </div>
        <div className="line">
          <b>Halo Studio</b>
          <span>2.4 km</span>
        </div>
        <small>Cut · Colour · Styling</small>
        <div className="fakeBook">
          View salon & book <ArrowRight />
        </div>
      </div>
    </div>
  );
}
export function Dashboard({ platform = false }: { platform?: boolean }) {
  return (
    <div className="dash">
      <div className="dashSide">
        <b>h⁺</b>
        <LayoutGrid />
        <CalendarDays />
        <Users />
        <Scissors />
      </div>
      <div className="dashBody">
        <div className="line">
          <span>{platform ? "Platform Admin" : "Salon Admin"}</span>
          <span>
            Overview <ChevronDown />
          </span>
        </div>
        <strong>
          {platform ? "Salon performance" : "Today at your salon"}
        </strong>
        <div className="metrics">
          {(platform
            ? [
                ["Salons", "18"],
                ["Active", "16"],
                ["Bookings", "342"],
              ]
            : [
                ["Bookings", "24"],
                ["Confirmed", "18"],
                ["Revenue", "₹18,400"],
              ]
          ).map(([k, v]) => (
            <div key={k}>
              {k}
              <b>{v}</b>
            </div>
          ))}
        </div>
        <div className="chart">
          <div className="line">
            <b>{platform ? "Bookings by salon" : "Confirmed revenue"}</b>
            <span>{platform ? "By salon" : "This week"}</span>
          </div>
          <div className="bars">
            {[28, 52, 39, 65, 55, 91, 75].map((n, i) => (
              <i key={n} style={{ height: n + "%" }}>
                <small>{platform ? i + 1 : "MTWTFSS"[i]}</small>
              </i>
            ))}
          </div>
        </div>
        <div className="line">
          <span>
            <Check /> {platform ? "Salon approvals" : "Cut & style"}
          </span>
          <b>{platform ? "2 pending" : "10:30 AM"}</b>
        </div>
      </div>
    </div>
  );
}
export function HeroArt() {
  return (
    <div className="scene" aria-hidden="true">
      <div className="objects">
        <div className="orbit" />
        <div className="orbit fine" />
        <div className="backPanel">
          <Dashboard />
        </div>
        <div className="handset">
          <Phone priority />
        </div>
        <div className="float booked">
          <i>
            <Check />
          </i>
          <div>
            <b>Booking confirmed</b>
            <small>Today · 10:30 AM</small>
          </div>
        </div>
        <div className="float service">
          <i>
            <Scissors />
          </i>
          <div>
            <b>Cut & style</b>
            <small>45 min</small>
          </div>
          <b>₹850</b>
        </div>
      </div>
    </div>
  );
}
