
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from "@/components/ui/button";
import { Menu, X } from 'lucide-react';

const Navbar = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  
  const toggleMenu = () => {
    setIsMenuOpen(!isMenuOpen);
  };

  return (
    <nav className="bg-white border-b border-gray-200 shadow-sm fixed w-full z-20">
      <div className="container mx-auto px-4 py-4">
        <div className="flex justify-between items-center">
          <div className="flex items-center">
            <Link to="/" className="flex items-center">
              <span className="text-tjb-blue font-bold text-2xl">UD. Tiga Jaya Berkah</span>
            </Link>
          </div>
          
          {/* Desktop Menu */}
          <div className="hidden md:flex items-center space-x-8">
            <Link to="/" className="text-gray-700 hover:text-tjb-blue font-medium transition-colors">
              Home
            </Link>
            <Link to="/products" className="text-gray-700 hover:text-tjb-blue font-medium transition-colors">
              Products
            </Link>
            <Link to="/about" className="text-gray-700 hover:text-tjb-blue font-medium transition-colors">
              About Us
            </Link>
            <Link to="/contact" className="text-gray-700 hover:text-tjb-blue font-medium transition-colors">
              Contact
            </Link>
            <Button variant="default" className="bg-tjb-blue hover:bg-blue-800 text-white ml-4">
              Request Quote
            </Button>
          </div>
          
          {/* Mobile menu button */}
          <div className="md:hidden">
            <Button variant="ghost" onClick={toggleMenu} size="icon">
              {isMenuOpen ? <X size={24} /> : <Menu size={24} />}
            </Button>
          </div>
        </div>
        
        {/* Mobile Menu */}
        {isMenuOpen && (
          <div className="md:hidden py-4 space-y-4">
            <Link to="/" className="block text-gray-700 hover:text-tjb-blue font-medium transition-colors py-2" onClick={toggleMenu}>
              Home
            </Link>
            <Link to="/products" className="block text-gray-700 hover:text-tjb-blue font-medium transition-colors py-2" onClick={toggleMenu}>
              Products
            </Link>
            <Link to="/about" className="block text-gray-700 hover:text-tjb-blue font-medium transition-colors py-2" onClick={toggleMenu}>
              About Us
            </Link>
            <Link to="/contact" className="block text-gray-700 hover:text-tjb-blue font-medium transition-colors py-2" onClick={toggleMenu}>
              Contact
            </Link>
            <Button variant="default" className="bg-tjb-blue hover:bg-blue-800 text-white w-full">
              Request Quote
            </Button>
          </div>
        )}
      </div>
    </nav>
  );
};

export default Navbar;
