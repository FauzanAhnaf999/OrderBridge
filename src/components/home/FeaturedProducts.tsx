
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";

const products = [
  {
    id: "technical-alcohol",
    title: "Technical Alcohol",
    description: "High-quality technical alcohol for industrial use, available in various concentrations.",
    image: "/placeholder.svg",
  },
  {
    id: "acetone",
    title: "Acetone",
    description: "Pure acetone for industrial applications, manufacturing, and chemical processes.",
    image: "/placeholder.svg",
  },
  {
    id: "ipa",
    title: "Isopropyl Alcohol (IPA)",
    description: "High-purity isopropyl alcohol for cleaning, disinfecting and manufacturing processes.",
    image: "/placeholder.svg",
  },
];

const FeaturedProducts = () => {
  return (
    <section className="py-16 bg-white">
      <div className="container mx-auto px-4">
        <div className="text-center mb-12">
          <h2 className="text-3xl font-bold text-tjb-blue mb-4">Our Featured Products</h2>
          <p className="text-gray-600 max-w-2xl mx-auto">
            We supply a wide range of high-quality chemical products for various industrial applications.
            Here are some of our most popular offerings:
          </p>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {products.map((product) => (
            <Card key={product.id} className="border border-gray-200 hover:shadow-lg transition-shadow">
              <CardHeader>
                <div className="aspect-video bg-gray-100 flex items-center justify-center mb-4">
                  <img 
                    src={product.image} 
                    alt={product.title}
                    className="max-h-full object-contain"
                  />
                </div>
                <CardTitle className="text-xl">{product.title}</CardTitle>
                <CardDescription>{product.description}</CardDescription>
              </CardHeader>
              <CardFooter>
                <Button asChild className="w-full bg-tjb-blue hover:bg-blue-800">
                  <Link to={`/products#${product.id}`}>
                    Learn More
                  </Link>
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
        
        <div className="text-center mt-12">
          <Button asChild variant="outline" className="border-tjb-blue text-tjb-blue hover:bg-tjb-blue hover:text-white">
            <Link to="/products">View All Products</Link>
          </Button>
        </div>
      </div>
    </section>
  );
};

export default FeaturedProducts;
