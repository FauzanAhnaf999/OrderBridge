
import Layout from "@/components/layout/Layout";

const AboutPage = () => {
  return (
    <Layout>
      <section className="py-16">
        <div className="container mx-auto px-4">
          <div className="max-w-4xl mx-auto">
            <h1 className="text-4xl font-bold text-tjb-blue mb-6 text-center">About UD. Tiga Jaya Berkah</h1>
            
            <div className="mb-12 text-center">
              <p className="text-xl text-gray-600">
                Your Trusted Partner for Quality Chemical Products
              </p>
            </div>
            
            <div className="mb-12">
              <img
                src="/placeholder.svg"
                alt="UD. Tiga Jaya Berkah Team"
                className="w-full h-auto rounded-lg shadow-md"
              />
            </div>
            
            <div className="prose max-w-none">
              <h2 className="text-2xl font-bold text-tjb-blue mb-4">Our Story</h2>
              <p className="mb-6">
                UD. Tiga Jaya Berkah was established with a clear mission: to provide high-quality chemical products to businesses across Indonesia. 
                What began as a small operation has grown into a trusted supplier of technical alcohol, acetone, IPA, and other essential chemicals for various industries.
              </p>
              <p className="mb-6">
                Our journey has been defined by our unwavering commitment to quality, reliability, and customer satisfaction. 
                Over the years, we have built strong relationships with manufacturers and customers alike, positioning ourselves as a key player in the chemical supply industry.
              </p>
              
              <h2 className="text-2xl font-bold text-tjb-blue mb-4 mt-8">Our Values</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
                <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100">
                  <h3 className="font-bold text-lg mb-2">Quality</h3>
                  <p className="text-gray-600">
                    We never compromise on the quality of our products. Each product undergoes 
                    rigorous quality checks to ensure it meets industry standards.
                  </p>
                </div>
                <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100">
                  <h3 className="font-bold text-lg mb-2">Integrity</h3>
                  <p className="text-gray-600">
                    We conduct our business with the highest level of integrity and transparency. 
                    Our customers can trust that we deliver what we promise.
                  </p>
                </div>
                <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100">
                  <h3 className="font-bold text-lg mb-2">Service</h3>
                  <p className="text-gray-600">
                    We are committed to providing exceptional service to our customers, 
                    from inquiry to delivery and beyond.
                  </p>
                </div>
              </div>
              
              <h2 className="text-2xl font-bold text-tjb-blue mb-4">Why Choose Us</h2>
              <ul className="space-y-4 mb-8">
                <li className="flex items-start">
                  <div className="w-8 h-8 rounded-full bg-tjb-blue text-white flex items-center justify-center mr-3 mt-1 flex-shrink-0">1</div>
                  <div>
                    <h3 className="font-semibold text-lg">Extensive Product Range</h3>
                    <p className="text-gray-600">
                      We offer a comprehensive range of chemical products to meet diverse industry needs.
                    </p>
                  </div>
                </li>
                <li className="flex items-start">
                  <div className="w-8 h-8 rounded-full bg-tjb-blue text-white flex items-center justify-center mr-3 mt-1 flex-shrink-0">2</div>
                  <div>
                    <h3 className="font-semibold text-lg">Competitive Pricing</h3>
                    <p className="text-gray-600">
                      Our established relationships with manufacturers allow us to offer quality products at competitive prices.
                    </p>
                  </div>
                </li>
                <li className="flex items-start">
                  <div className="w-8 h-8 rounded-full bg-tjb-blue text-white flex items-center justify-center mr-3 mt-1 flex-shrink-0">3</div>
                  <div>
                    <h3 className="font-semibold text-lg">Reliable Delivery</h3>
                    <p className="text-gray-600">
                      We understand the importance of timely delivery in maintaining production schedules.
                    </p>
                  </div>
                </li>
                <li className="flex items-start">
                  <div className="w-8 h-8 rounded-full bg-tjb-blue text-white flex items-center justify-center mr-3 mt-1 flex-shrink-0">4</div>
                  <div>
                    <h3 className="font-semibold text-lg">Technical Expertise</h3>
                    <p className="text-gray-600">
                      Our team has extensive knowledge about our products and can provide technical guidance.
                    </p>
                  </div>
                </li>
              </ul>
              
              <h2 className="text-2xl font-bold text-tjb-blue mb-4">Our Commitment</h2>
              <p className="mb-6">
                At UD. Tiga Jaya Berkah, we are committed to supporting the growth and success of our customers' businesses. 
                We continuously strive to enhance our product offerings, improve our services, and stay updated with industry trends and requirements.
              </p>
              <p className="mb-6">
                We believe in building lasting relationships with our customers, based on mutual trust and benefit. 
                Your satisfaction is our priority, and we work diligently to ensure that every interaction with us is positive and productive.
              </p>
            </div>
          </div>
        </div>
      </section>
      
      {/* Call to Action Section */}
      <section className="py-12 bg-tjb-blue text-white">
        <div className="container mx-auto px-4 text-center">
          <h2 className="text-3xl font-bold mb-4">Ready to Partner with Us?</h2>
          <p className="text-lg max-w-2xl mx-auto mb-8">
            Contact us today to discuss how we can meet your chemical supply needs.
          </p>
          <a 
            href="/contact" 
            className="inline-block bg-white text-tjb-blue font-semibold px-6 py-3 rounded hover:bg-gray-100 transition-colors"
          >
            Get in Touch
          </a>
        </div>
      </section>
    </Layout>
  );
};

export default AboutPage;
