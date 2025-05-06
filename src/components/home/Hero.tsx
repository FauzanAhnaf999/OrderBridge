
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";

const Hero = () => {
  return (
    <div className="bg-gradient-to-b from-tjb-gray to-white py-20">
      <div className="container mx-auto px-4">
        <div className="max-w-3xl mx-auto text-center">
          <h1 className="text-4xl md:text-5xl font-bold text-tjb-blue mb-6">
            Premium Quality Chemical Products Supplier
          </h1>
          <p className="text-lg md:text-xl text-gray-700 mb-8">
            UD. Tiga Jaya Berkah is your trusted partner for high-quality technical alcohol, acetone, IPA, and other chemical products for industrial applications.
          </p>
          <div className="flex flex-col sm:flex-row justify-center gap-4">
            <Button asChild className="bg-tjb-blue hover:bg-blue-800 text-white px-8 py-6 text-lg">
              <Link to="/products">
                Explore Products
              </Link>
            </Button>
            <Button asChild variant="outline" className="border-tjb-blue text-tjb-blue hover:text-white hover:bg-tjb-blue px-8 py-6 text-lg">
              <Link to="/contact">
                Contact Us
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Hero;
