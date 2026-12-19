import Navbar from './Navbar';
import './Footer.css';

export default function Footer() {
  return (
    <footer className="site-footer">

      <div className="container footer-inner">

        <Navbar />

        <div className="footer-without-nav">

          <div className="footer-text">
              <p className="eyebrow">Handmade • Created with care</p>
              <p>&copy; {new Date().getFullYear()} Ed Weatherhead Jewellery • ABN 75218463253</p>
          </div>        {/* close footer-text */}

          <div className="greengeeks"> {/* <!-- GreenGeeks Seal Code --> */}
            <a href="https://www.greengeeks.com/going-green/" target="_blank">
              <img src="https://static.greengeeks.com/ggseal/Green_13.png" />
            </a>
          </div> {/* <!-- End GreenGeeks Seal Code --> */}

        </div>        {/* close footer-without-nav */}
      </div> {/* close footer-inner */}
    </footer>
  );
}



