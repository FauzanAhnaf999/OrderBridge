
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";

const AboutSection = () => {
  return (
    <section className="py-16 bg-tjb-gray">
      <div className="container mx-auto px-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-12 items-center">
          <div>
            <div className="bg-white p-6 rounded-lg shadow-lg">
              <img 
                src="/placeholder.svg" 
                alt="UD. Tiga Jaya Berkah Facility" 
                className="w-full h-auto rounded"
              />
            </div>
          </div>
          
          <div>
            <h2 className="text-3xl font-bold text-tjb-blue mb-4">About UD. Tiga Jaya Berkah</h2>
            
            <p className="text-gray-700 mb-4">
              UD. Tiga Jaya Berkah is a leading supplier of chemical products in Indonesia. With years of experience in the industry, we have established ourselves as a reliable partner for businesses requiring high-quality chemical supplies.
            </p>
            
            <p className="text-gray-700 mb-6">
              We specialize in providing premium technical alcohol, acetone, isopropyl alcohol (IPA), and other chemical products for various industrial applications. Our commitment to quality, competitive pricing, and excellent customer service sets us apart in the market.
            </p>
            
            <div className="space-y-4">
              <div className="flex items-start">
                <div className="w-12 h-12 rounded-full bg-tjb-blue flex items-center justify-center text-white mr-4 flex-shrink-0">
                  <span className="font-bold">01</span>
                </div>
                <div>
                  <h3 className="font-bold text-lg">Quality Products</h3>
                  <p className="text-gray-600">We source only the highest quality chemicals from trusted manufacturers.</p>
                </div>
              </div>
              
              <div className="flex items-start">
                <div className="w-12 h-12 rounded-full bg-tjb-blue flex items-center justify-center text-white mr-4 flex-shrink-0">
                  <span className="font-bold">02</span>
                </div>
                <div>
                  <h3 className="font-bold text-lg">Reliable Supply</h3>
                  <p className="text-gray-600">Consistent and timely delivery to meet your business needs.</p>
                </div>
              </div>
              
              <div className="flex items-start">
                <div className="w-12 h-12 rounded-full bg-tjb-blue flex items-center justify-center text-white mr-4 flex-shrink-0">
                  <span className="font-bold">03</span>
                </div>
                <div>
                  <h3 className="font-bold text-lg">Competitive Pricing</h3>
                  <p className="text-gray-600">Cost-effective solutions without compromising on quality.</p>
                </div>
              </div>
            </div>
            
            <Button asChild className="mt-8 bg-tjb-blue hover:bg-blue-800">
              <Link to="/about">Learn More About Us</Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
};

export default AboutSection;
