
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";

const ContactCTA = () => {
  return (
    <section className="py-16 bg-tjb-blue text-white">
      <div className="container mx-auto px-4 text-center">
        <h2 className="text-3xl font-bold mb-6">Ready to Order or Have Questions?</h2>
        
        <p className="text-lg max-w-2xl mx-auto mb-8">
          Whether you're looking to place an order or need more information about our products, 
          our team is ready to assist you. Contact us today for quotes, technical specifications,
          or any inquiries.
        </p>
        
        <div className="flex flex-col sm:flex-row justify-center gap-4">
          <Button asChild className="bg-white text-tjb-blue hover:bg-gray-100">
            <Link to="/contact">
              Contact Us
            </Link>
          </Button>
          
          <Button asChild variant="outline" className="border-white text-white hover:bg-white hover:text-tjb-blue">
            <a href="tel:+6212345678">
              Call Now: +62 123 4567 890
            </a>
          </Button>
        </div>
      </div>
    </section>
  );
};

export default ContactCTA;
