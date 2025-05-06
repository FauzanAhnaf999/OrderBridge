
import { useState } from "react";
import Layout from "@/components/layout/Layout";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

// Product data
const products = [
  {
    id: "technical-alcohol",
    title: "Technical Alcohol",
    category: "alcohols",
    description: "High-quality technical alcohol for industrial use, available in various concentrations.",
    details: "Technical alcohol, also known as denatured alcohol, is ethanol that has been mixed with additives to make it undrinkable. It is used as a solvent in various industrial applications.",
    specifications: [
      "Available in concentrations from 70% to 99.9%",
      "Available in various package sizes",
      "USP and industrial grades available",
      "Conforms to industry standards"
    ],
    applications: [
      "Cleaning and disinfection",
      "Manufacturing processes",
      "Laboratory applications",
      "Extraction processes"
    ],
    image: "/placeholder.svg",
  },
  {
    id: "acetone",
    title: "Acetone",
    category: "solvents",
    description: "Pure acetone for industrial applications, manufacturing, and chemical processes.",
    details: "Acetone is a colorless, volatile, and flammable liquid that is an important solvent for many plastics and synthetic fibers. It's commonly used in various industrial and laboratory applications.",
    specifications: [
      "99.5% minimum purity",
      "Clear, colorless liquid",
      "Available in various package sizes",
      "Conforms to ACS standards"
    ],
    applications: [
      "Paint thinner and remover",
      "Nail polish remover",
      "Laboratory solvent",
      "Manufacturing of plastics and fibers"
    ],
    image: "/placeholder.svg",
  },
  {
    id: "ipa",
    title: "Isopropyl Alcohol (IPA)",
    category: "alcohols",
    description: "High-purity isopropyl alcohol for cleaning, disinfecting, and manufacturing processes.",
    details: "Isopropyl alcohol is a chemical compound with the formula C3H8O. It is a colorless, flammable liquid with a strong odor. It is the simplest example of a secondary alcohol.",
    specifications: [
      "Available in 70%, 91%, and 99% concentrations",
      "USP and technical grades available",
      "Various packaging options",
      "Meets industry standards"
    ],
    applications: [
      "Electronics cleaning",
      "Medical disinfection",
      "Manufacturing processes",
      "Laboratory applications"
    ],
    image: "/placeholder.svg",
  },
  {
    id: "methanol",
    title: "Methanol",
    category: "alcohols",
    description: "Industrial-grade methanol for various chemical applications.",
    details: "Methanol, also known as methyl alcohol, is a chemical used as an industrial solvent, pesticide, and alternative fuel source. It's a colorless, volatile, flammable liquid with a distinctive smell.",
    specifications: [
      "99.85% minimum purity",
      "Clear, colorless liquid",
      "Various packaging options",
      "Meets ASTM D1152 specifications"
    ],
    applications: [
      "Production of formaldehyde",
      "Solvent for industrial processes",
      "Fuel additive",
      "Antifreeze component"
    ],
    image: "/placeholder.svg",
  },
  {
    id: "ethyl-acetate",
    title: "Ethyl Acetate",
    category: "solvents",
    description: "Premium ethyl acetate for coatings, adhesives, and industrial applications.",
    details: "Ethyl acetate is an organic compound with the formula CH3COOC2H5. This colorless liquid has a characteristic sweet smell and is used in glues, nail polish removers, and as a laboratory solvent.",
    specifications: [
      "99.5% minimum purity",
      "Low water content",
      "Various packaging sizes",
      "Conforms to industry specifications"
    ],
    applications: [
      "Paints and coatings",
      "Adhesives",
      "Printing inks",
      "Extraction solvent"
    ],
    image: "/placeholder.svg",
  },
  {
    id: "toluene",
    title: "Toluene",
    category: "solvents",
    description: "Industrial toluene for paint thinners, adhesives, and industrial processes.",
    details: "Toluene is an aromatic hydrocarbon commonly used as an industrial solvent. It's a colorless, water-insoluble liquid with the smell associated with paint thinners.",
    specifications: [
      "99.5% minimum purity",
      "Low moisture content",
      "Various packaging options",
      "Meets ASTM D841 specifications"
    ],
    applications: [
      "Paint and coating solvent",
      "Chemical production",
      "Fuel additive",
      "Rubber production"
    ],
    image: "/placeholder.svg",
  },
];

const ProductsPage = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [activeTab, setActiveTab] = useState("all");
  
  // Filter products based on search term and active tab
  const filteredProducts = products.filter(product => {
    const matchesSearch = product.title.toLowerCase().includes(searchTerm.toLowerCase()) || 
                         product.description.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesTab = activeTab === "all" || product.category === activeTab;
    
    return matchesSearch && matchesTab;
  });

  return (
    <Layout>
      <section className="py-16">
        <div className="container mx-auto px-4">
          <div className="text-center mb-12">
            <h1 className="text-4xl font-bold text-tjb-blue mb-4">Our Products</h1>
            <p className="text-gray-600 max-w-2xl mx-auto">
              We offer a comprehensive range of high-quality chemical products for various 
              industrial applications. Browse our catalog below or contact us for custom requirements.
            </p>
          </div>
          
          <div className="mb-8">
            <div className="flex flex-col md:flex-row gap-4 mb-4">
              <Input
                type="text"
                placeholder="Search products..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="md:max-w-md"
              />
            </div>
            
            <Tabs defaultValue="all" value={activeTab} onValueChange={setActiveTab}>
              <TabsList className="mb-8">
                <TabsTrigger value="all">All Products</TabsTrigger>
                <TabsTrigger value="alcohols">Alcohols</TabsTrigger>
                <TabsTrigger value="solvents">Solvents</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
          
          {filteredProducts.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {filteredProducts.map((product) => (
                <Card key={product.id} id={product.id} className="border border-gray-200 hover:shadow-lg transition-shadow">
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
                  <CardContent>
                    <div className="space-y-3">
                      <p className="text-sm">{product.details}</p>
                      
                      <div>
                        <h4 className="font-semibold text-sm">Specifications:</h4>
                        <ul className="list-disc pl-5 text-sm">
                          {product.specifications.map((spec, index) => (
                            <li key={index}>{spec}</li>
                          ))}
                        </ul>
                      </div>
                      
                      <div>
                        <h4 className="font-semibold text-sm">Applications:</h4>
                        <ul className="list-disc pl-5 text-sm">
                          {product.applications.map((app, index) => (
                            <li key={index}>{app}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </CardContent>
                  <CardFooter>
                    <Button asChild className="w-full bg-tjb-blue hover:bg-blue-800">
                      <a href="/contact">
                        Request Quote
                      </a>
                    </Button>
                  </CardFooter>
                </Card>
              ))}
            </div>
          ) : (
            <div className="text-center py-12">
              <p className="text-gray-500">No products found matching your search criteria.</p>
              <Button 
                onClick={() => {
                  setSearchTerm("");
                  setActiveTab("all");
                }}
                variant="outline" 
                className="mt-4"
              >
                Clear Filters
              </Button>
            </div>
          )}
          
          <div className="mt-16 p-8 bg-tjb-gray rounded-lg">
            <div className="text-center">
              <h2 className="text-2xl font-bold text-tjb-blue mb-4">Need a Custom Solution?</h2>
              <p className="text-gray-600 mb-6">
                Don't see what you're looking for? We offer custom solutions and can source specific chemicals
                for your business needs. Contact our team to discuss your requirements.
              </p>
              <Button asChild className="bg-tjb-blue hover:bg-blue-800">
                <a href="/contact">Contact Us</a>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </Layout>
  );
};

export default ProductsPage;
