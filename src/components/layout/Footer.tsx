
import { Link } from 'react-router-dom';
import { Mail, Phone, MapPin, Clock } from 'lucide-react';

const Footer = () => {
  return (
    <footer className="bg-tjb-blue text-white pt-12 pb-6">
      <div className="container mx-auto px-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {/* Company Information */}
          <div>
            <h3 className="text-xl font-bold mb-4">UD. Tiga Jaya Berkah</h3>
            <p className="mb-4">Your trusted supplier of quality chemical products including technical alcohol, acetone, and IPA.</p>
            <div className="space-y-2">
              <div className="flex items-center">
                <MapPin size={18} className="mr-2" />
                <span>Jakarta, Indonesia</span>
              </div>
              <div className="flex items-center">
                <Phone size={18} className="mr-2" />
                <span>+62 123 4567 890</span>
              </div>
              <div className="flex items-center">
                <Mail size={18} className="mr-2" />
                <span>info@tigajayaberkah.com</span>
              </div>
              <div className="flex items-center">
                <Clock size={18} className="mr-2" />
                <span>Mon - Fri: 8:00 - 17:00</span>
              </div>
            </div>
          </div>
          
          {/* Quick Links */}
          <div>
            <h3 className="text-xl font-bold mb-4">Quick Links</h3>
            <ul className="space-y-2">
              <li>
                <Link to="/" className="hover:text-tjb-light-blue transition-colors">
                  Home
                </Link>
              </li>
              <li>
                <Link to="/products" className="hover:text-tjb-light-blue transition-colors">
                  Products
                </Link>
              </li>
              <li>
                <Link to="/about" className="hover:text-tjb-light-blue transition-colors">
                  About Us
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-tjb-light-blue transition-colors">
                  Contact
                </Link>
              </li>
            </ul>
          </div>
          
          {/* Products */}
          <div>
            <h3 className="text-xl font-bold mb-4">Our Products</h3>
            <ul className="space-y-2">
              <li>
                <Link to="/products#technical-alcohol" className="hover:text-tjb-light-blue transition-colors">
                  Technical Alcohol
                </Link>
              </li>
              <li>
                <Link to="/products#acetone" className="hover:text-tjb-light-blue transition-colors">
                  Acetone
                </Link>
              </li>
              <li>
                <Link to="/products#ipa" className="hover:text-tjb-light-blue transition-colors">
                  Isopropyl Alcohol (IPA)
                </Link>
              </li>
              <li>
                <Link to="/products" className="hover:text-tjb-light-blue transition-colors">
                  View All Products
                </Link>
              </li>
            </ul>
          </div>
        </div>
        
        <div className="border-t border-blue-700 mt-8 pt-6 text-center text-sm">
          <p>© {new Date().getFullYear()} UD. Tiga Jaya Berkah. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
