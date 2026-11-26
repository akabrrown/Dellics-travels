import type { Metadata } from 'next';
import { 
  HeroSection, 
  UniversityPartners, 
  HowItWorksSection, 
  ServicesSection, 
  RecommendedServices, 
  DashboardShowcase, 
  WhyChooseUsSection, 
  FaqSection
} from '../components/home';

export const metadata: Metadata = {
  title: 'Dellics Education Consult – Your International Education & Student Mobility Partner',
  description: 'Dellics Education Consult – Your International Education & Student Mobility Partner. We turn study abroad aspirations into reality with end-to-end support.',
};

export default function ConsultHome() {
  return (
    <main className="min-h-screen font-sans">
      <HeroSection />
      <UniversityPartners />
      <HowItWorksSection />
      <ServicesSection />
      <RecommendedServices />
      <DashboardShowcase />
      <WhyChooseUsSection />
      <FaqSection />
    </main>
  );
}

