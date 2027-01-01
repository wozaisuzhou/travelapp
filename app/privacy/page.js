import LegalPage from '../../components/LegalPage';

export const metadata = { title: 'Privacy Policy · TripPigeon' };

export default function Privacy() {
  return (
    <LegalPage title="Privacy Policy">
      <p>TripPigeon is a free trip planner and map animation tool made by SHUNJI Studio. We do not sell your data or show ads.</p>

      <h2>What stays on your device</h2>
      <ul>
        <li>Your trips, places, notes, budget, avatar and language are saved in your browser.</li>
        <li>Photos and videos you add to stops are saved only in your browser. They are never uploaded.</li>
        <li>Videos and images you export are created on your device.</li>
        <li>Share links carry the trip inside the link itself. Anyone who has the link can read it. We do not store it.</li>
      </ul>

      <h2>What we store if you create an account</h2>
      <ul>
        <li>Your email address, a nickname and a salted hash of your password (not the password itself).</li>
        <li>Your travel data (trips, places, notes, budget and avatar), so you can use it on other devices.</li>
        <li>A sign-in cookie that lasts up to 30 days. It is used only to keep you signed in.</li>
      </ul>
      <p>You can delete your account at any time from the account window. This removes your account and the data stored with it. Data saved in your browser stays until you clear it.</p>

      <h2>Feedback</h2>
      <p>If you send us feedback, we store your message, the email address you give (optional), your language and, if you are signed in, a link to your account.</p>

      <h2>Visitor statistics</h2>
      <p>We use Vercel Web Analytics to count visits and page views. It does not use cookies. It records things like the page visited, the referring site, country, device type and browser. We remove everything after the page path from the address before it is sent, so shared trips and password reset links are not included.</p>

      <h2>Location</h2>
      <p>We ask for your location only when you choose to use it as a starting point. Your browser asks for permission first. The coordinates are used to look up the place name and become part of your trip.</p>

      <h2>Other services</h2>
      <p>To draw maps and find places, information is sent to these services:</p>
      <ul>
        <li><b>Geoapify</b> (through our server): search text and coordinates, for places, hotels and road routes.</li>
        <li><b>OpenFreeMap</b>, <b>OpenRailRouting</b>, <b>Wikidata, Wikipedia, Wikimedia Commons and Wikivoyage</b> and <b>open.er-api.com</b> (directly from your browser): the map area, station coordinates or place names needed, and, as with any website, your IP address.</li>
        <li><b>YouTube API Services</b>: place names are searched through our server, and a video player loads from YouTube when you play a video. See the <a href="https://policies.google.com/privacy" target="_blank" rel="noopener">Google Privacy Policy</a>.</li>
        <li><b>Resend</b> (through our server): your email address, to send a password reset link when you ask for one.</li>
        <li>Our hosting and database providers, which process requests and store account data and may keep technical logs.</li>
      </ul>
      <p>We keep results of place and route lookups for up to 180 days to avoid repeating requests. They are not linked to your account. We briefly use your IP address to limit abuse.</p>
      <p>If your browser offers built-in translation, the app may use it on your device. Booking and travel links open other websites, which have their own policies.</p>

      <h2>Children</h2>
      <p>TripPigeon is not intended for children under 13.</p>

      <h2>Changes</h2>
      <p>If this policy changes, we will update this page and the date above.</p>
    </LegalPage>
  );
}
