import Navbar from '../components/Navbar';
import Hero from '../components/Hero';
import Monitor from '../components/Monitor';
import Contacts from '../components/Contacts';
import Info from '../components/Info';
import Footer from '../components/Footer';

export default function Home() {
  return (
    <>
      <Navbar />
      <main>
        <Hero />
        <Monitor />
        <Contacts />
        <Info />
      </main>
      <Footer />
    </>
  );
}
