import LegalPage from '../../components/LegalPage';

export const metadata = { title: 'Terms of Use · TripPigeon' };

export default function Terms() {
  return (
    <LegalPage title="Terms of Use">
      <p>By using TripPigeon you agree to these terms. TripPigeon is a free service made by SHUNJI Studio.</p>

      <h2>Travel information</h2>
      <p>Routes, distances, travel times, prices, places, hotels and entry information are estimates or come from third-party and community sources. They can be wrong or out of date. Check with the airline, operator, venue or government before you book or travel. TripPigeon does not sell tickets or rooms; bookings are between you and the website you book with.</p>

      <h2>Your content</h2>
      <p>Your trips, notes and photos remain yours. Only add content you have the right to use.</p>
      <p>You may share the videos and images you export, including on social media. Please keep the map credits shown on them, which the map data licences require.</p>

      <h2>Fair use</h2>
      <p>Do not misuse the service: no automated bulk requests, no attempts to break its security, and nothing unlawful.</p>

      <h2>Third-party services</h2>
      <p>Map data © OpenStreetMap contributors. Videos are provided through YouTube; by watching them you agree to the <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener">YouTube Terms of Service</a>. See also our <a href="/privacy">Privacy Policy</a>.</p>

      <h2>No warranty</h2>
      <p>The service is provided as is. It may change, have errors or stop. To the extent the law allows, SHUNJI Studio is not liable for losses from using it.</p>

      <h2>Changes</h2>
      <p>If these terms change, we will update this page and the date above.</p>
    </LegalPage>
  );
}
