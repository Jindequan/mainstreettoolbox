import { INDUSTRY_META, TOOLS } from '../tools';
import { services as homeownerServices, servicePath } from './homeowner-prices';
import { routes as p7mRoutes, href as p7mHref } from '../tools/p7m/routes';

export type CatalogEntry = { name: string; href: string; description: string; category: string; aliases?: string };
type Featured = { label: string; href: string };
export const industries: { id: string; name: string; href: string; description: string; icon: string; links: Featured[] }[] = [
  { id: 'restaurant', name: 'Restaurant & food', href: '/restaurant/', description: 'Price menus, manage food costs and run every shift.', icon: 'restaurant', links: [
    { label: 'Food Cost Calculator', href: '/food-cost-calculator/' }, { label: 'Restaurant Checklist', href: '/restaurant-checklist/' }, { label: 'Menu Maker', href: '/menu-maker/' }] },
  { id: 'cleaning', name: 'Cleaning services', href: '/cleaning/', description: 'Build cleaning quotes, invoices and checklists.', icon: 'cleaning', links: [
    { label: 'Cleaning Estimate Calculator', href: '/cleaning/cleaning-estimate-calculator/' }, { label: 'Commercial Cleaning Quote', href: '/cleaning/commercial-cleaning-contract-quote/' }, { label: 'Cleaning Invoice Generator', href: '/cleaning/cleaning-invoice-generator/' }] },
  { id: 'lawn', name: 'Lawn & landscaping', href: '/lawn/', description: 'Estimate jobs, mowing, seasonal work and materials.', icon: 'lawn', links: [
    { label: 'Lawn Mowing Calculator', href: '/lawn/lawn-mowing-price-calculator/' }, { label: 'Lawn Care Estimate', href: '/lawn/lawn-care-estimate-generator/' }, { label: 'Snow Removal Pricing', href: '/lawn/snow-removal-pricing-calculator/' }, { label: 'Plant Spacing Calculator', href: '/lawn/plant-spacing-calculator/' }] },
  { id: 'construction', name: 'Construction & trades', href: '/construction/', description: 'Plan labor, materials, bids and actual job costs.', icon: 'construction', links: [
    { label: 'Construction Cost Estimator', href: '/construction/construction-cost-estimator/' }, { label: 'Contractor Hourly Rate', href: '/construction/contractor-hourly-rate-calculator/' }, { label: 'Quote vs. Actual Worksheet', href: '/construction/quote-vs-actual/' }, { label: 'Wallpaper Calculator', href: '/tools/wallpaper-calculator/' }] },
  { id: 'retail', name: 'Retail & e-commerce', href: '/retail/', description: 'Calculate margins, organize stock and prepare shipments.', icon: 'retail', links: [
    { label: 'Retail Math Calculator', href: '/retail/retail-math-calculator/' }, { label: 'Thermal Label Print Test', href: '/tools/thermal-label-print-test/' }, { label: 'Amazon FBA Box Converter', href: '/tools/amazon-fba-box-content-converter/' }] },
  { id: 'salon', name: 'Salon & barber', href: '/salon/', description: 'Compare booth rent, commission and service prices.', icon: 'salon', links: [
    { label: 'Booth Rent vs Commission', href: '/salon/booth-rent-commission-calculator/' }, { label: 'Service Price List Builder', href: '/salon/service-price-list-builder/' }] },
  { id: 'auto', name: 'Auto glass', href: '/auto/', description: 'Estimate windshield replacement and related costs.', icon: 'auto', links: [
    { label: 'Windshield Replacement Cost', href: '/auto/windshield-replacement-cost-calculator/' }] },
  { id: 'landlord', name: 'Rental property', href: '/landlord/', description: 'Work through deposits, deductions and notices.', icon: 'landlord', links: [
    { label: 'Deposit Refund Calculator', href: '/landlord/security-deposit-refund-calculator/' }, { label: 'Deposit Demand Letter', href: '/landlord/security-deposit-demand-letter/' }] },
];

const entry = (name: string, href: string, description: string, category: string, aliases = ''): CatalogEntry => ({ name, href, description, category, aliases });
const extras: CatalogEntry[] = [
  entry('Restaurant Checklist','/restaurant-checklist/','Opening, closing and kitchen cleaning checklist; printable PDF.','Restaurant & food','shift routines opening checklist'),
  entry('Food Cost Calculator','/food-cost-calculator/','Plate cost, menu price and target food cost percentage.','Restaurant & food','plate margin'),
  entry('Bar Pour Cost Calculator','/bar-pour-cost-calculator/','Liquor, draft beer and wine cost per pour.','Restaurant & food','bar liquor'),
  entry('Catering Pricing Calculator','/catering-pricing-calculator/','Price catering jobs from food, labor and margin.','Restaurant & food','per person catering estimate'),
  entry('Restaurant Startup Costs Spreadsheet','/restaurant-startup-costs-spreadsheet/','Editable startup budget with CSV export.','Restaurant & food'),
  entry('How Much Does a Food Truck Cost?','/how-much-does-a-food-truck-cost/','Food truck startup and rental cost guide.','Restaurant & food'),
  entry('Menu Maker','/menu-maker/','Design and print a menu.','Restaurant & food','menu design'),
  entry('Free Estimate Generator','/estimate-generator/','Create itemized estimates for service jobs.','Everyday business','quote proposal bid invoice'),
  entry('Mileage Deduction Calculator & Log','/mileage-deduction-calculator/','Business mileage rates and printable log.','Everyday business','irs mileage expenses'),
  entry('Minimum Wage Calculator by State','/minimum-wage-calculator/','State wage and tipped rules, weekly and monthly pay.','Everyday business','payroll wages'),
  entry('Plant Spacing Calculator','/lawn/plant-spacing-calculator/','Plan actual plant centers in rectangle or L-shaped beds with staggered rows and obstacle clearance.','Lawn & landscaping','plant spacing calculator plant count garden bed spacing how many plants per area triangular planting layout'),
  entry('PTO Calculator','/tools/pto-calculator/','Calculate paid time off accrual and reconcile pay-period balances with a private CSV check.','Everyday business','pto accrual calculator paid time off vacation leave payroll reconciliation balance'),
  entry('Commercial Cleaning Contract Quote Calculator','/cleaning/commercial-cleaning-contract-quote/','Fixed monthly cleaning quote from visits, crew cost and overhead.','Cleaning services','cleaning quote janitorial recurring clean'),
  entry('Contractor Quote vs. Actual Worksheet','/construction/quote-vs-actual/','Track estimates, actual costs, variance and job margin.','Construction & trades','job costing spreadsheet'),
  entry('Wallpaper Calculator','/tools/wallpaper-calculator/','Estimate wallpaper rolls with pattern repeat, full-height strips and a printable cut plan.','Construction & trades','wallpaper roll calculator pattern match how many rolls wallpaper rolls cut plan'),
  entry('Painting Cost Calculator','/construction/painting-estimate-calculator/','Interior and exterior painting quote from labor and materials.','Construction & trades'),
  entry('4×6 Thermal Label Print Test','/tools/thermal-label-print-test/','Exact-size 4×6 inch and 100×150 mm PDF and vector print gauge.','Retail & e-commerce','shipping label printer calibration 4x6 100x150 actual size'),
  entry('Amazon FBA Box Content Converter','/tools/amazon-fba-box-content-converter/','Match supplier packing lists to Amazon shipment box contents.','Retail & e-commerce','amazon seller packing list SKU'),
  entry('Rug Size for a Queen Bed','/tools/rug-size-for-queen-bed/','Compare rugs in a measured bedroom with true scale, furniture footprints and door-swing geometry.','Homeowner guides','queen bed rug size rug placement visualizer 8x10 9x12 bedroom rug calculator'),
  entry('Homeowner Service Price Guides','/homeowners/','Homeowner service pricing guides and quote checkers.','Homeowner guides'),
  entry('Service Business Pricing Benchmarks','/benchmarks/service-pricing-2026/','Sourced pricing bands across service businesses.','Guides','2026 benchmarks'),
  entry('How to Calculate Food Cost','/guides/food-cost-percentage/','Food cost percentage tutorial and benchmarks.','Restaurant & food'),
  entry('House Cleaning Prices Guide','/guides/house-cleaning-prices/','Cleaning pricing by home size and clean type.','Cleaning services'),
  entry('Cleaning Invoice Template Guide','/guides/cleaning-invoice-template/','What a cleaning invoice must include.','Cleaning services'),
  entry('Post-Construction Cleaning Rates','/guides/post-construction-cleaning-rates/','Cleaning rate bands, scope and bids.','Cleaning services'),
  entry('Booth Rent vs Commission Guide','/guides/booth-rent-vs-commission/','Salon and barber pay structures.','Salon & barber'),
  entry('Price List Templates','/guides/price-list-templates/','Printable prices for service businesses.','Everyday business'),
  entry('Repricing Recurring Clients','/guides/reprice-recurring-clients/','Reprice recurring service jobs.','Guides'),
];

const registered = TOOLS.map(t => entry(t.name, `/${t.industry}/${t.slug}/`, t.tagline, industries.find(i=>i.id===t.industry)?.name ?? INDUSTRY_META[t.industry]?.name ?? 'Tools'));
const hubs = industries.map(i=>entry(i.name, i.href, i.description, 'Industry', i.id));
const homeowners = homeownerServices.map(s=>entry(`${s.name} cost guide`, servicePath(s), s.description, 'Homeowner guides'));
const documents = p7mRoutes.flatMap(r=>[entry(r.title.en, p7mHref('en',r), r.desc.en, 'Document tools','p7m invoice pdf xml'), entry(r.title.it, p7mHref('it',r),r.desc.it,'Document tools (Italian)','p7m fattura xml')]);
export const toolCatalog = [...new Map([...extras,...registered,...hubs,...homeowners,...documents].map(t=>[t.href,t])).values()];

export const everydayLinks: Featured[] = [
  { label: 'Estimate Generator', href: '/estimate-generator/' },
  { label: 'Mileage Deduction Calculator', href: '/mileage-deduction-calculator/' },
  { label: 'Minimum Wage Calculator', href: '/minimum-wage-calculator/' },
  { label: 'PTO Calculator', href: '/tools/pto-calculator/' },
  { label: 'Service Price List Builder', href: '/salon/service-price-list-builder/' },
];
