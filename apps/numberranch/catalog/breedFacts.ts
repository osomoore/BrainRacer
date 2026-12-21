/** Short, kid-friendly notes for catalog horses that share a real breed name. */
export interface BreedFact {
  readonly text: string;
  readonly source: string;
  readonly url: string;
}

const facts: Readonly<Record<string, BreedFact>> = {
  'Quarter Horse': {
    text: 'Quarter Horses are known for their versatility and appear in many riding and ranch events.',
    source: 'Ohio Quarter Horse Association',
    url: 'https://www.oqha.com/what-is-a-quarter-horse',
  },
  Morgan: {
    text: 'The Morgan is an early American breed known for adapting to riding, driving, ranch work, and sport.',
    source: 'American Morgan Horse Association',
    url: 'https://www.morganhorse.com/about-morgan/statement/',
  },
  Thoroughbred: {
    text: 'The Jockey Club maintains the American Stud Book, which records registered Thoroughbreds.',
    source: 'The Jockey Club',
    url: 'https://www.registry.jockeyclub.com/RegistryIncludes/pdfs/rule_book.pdf',
  },
  'Wild Mustang': {
    text: 'Mustangs are free-roaming horses of the American West. The Bureau of Land Management helps manage them on public lands.',
    source: 'U.S. Bureau of Land Management',
    url: 'https://www.blm.gov/programs/wild-horse-and-burro',
  },
  'Painted Mustang': {
    text: 'Mustangs are free-roaming horses of the American West. The Bureau of Land Management helps manage them on public lands.',
    source: 'U.S. Bureau of Land Management',
    url: 'https://www.blm.gov/programs/wild-horse-and-burro',
  },
  'Desert Mustang': {
    text: 'Mustangs are free-roaming horses of the American West. The Bureau of Land Management helps manage them on public lands.',
    source: 'U.S. Bureau of Land Management',
    url: 'https://www.blm.gov/programs/wild-horse-and-burro',
  },
  Arabian: {
    text: 'Arabian horses are especially well known for endurance riding and can also compete in many other events.',
    source: 'Arabian Horse Association',
    url: 'https://www.arabianhorses.org/discover/arabian-horses/',
  },
  'Ebony Friesian': {
    text: 'Friesians were developed in the Netherlands; the worldwide Friesian registry is based there.',
    source: 'U.S. Equestrian Federation',
    url: 'https://www.usef.org/compete/breeds/friesian',
  },
  'Blanket Appaloosa': {
    text: 'Appaloosas have many coat patterns. Their history is closely connected with the Nez Perce people and the Palouse region.',
    source: 'Appaloosa Horse Club',
    url: 'https://www.appaloosa.com/who-we-are',
  },
  'Snowflake Appaloosa': {
    text: 'Appaloosas have many coat patterns. Their history is closely connected with the Nez Perce people and the Palouse region.',
    source: 'Appaloosa Horse Club',
    url: 'https://www.appaloosa.com/who-we-are',
  },
  'Leopard Appaloosa': {
    text: 'Appaloosas have many coat patterns. Their history is closely connected with the Nez Perce people and the Palouse region.',
    source: 'Appaloosa Horse Club',
    url: 'https://www.appaloosa.com/who-we-are',
  },
  'Peacock Appaloosa': {
    text: 'Appaloosas have many coat patterns. Their history is closely connected with the Nez Perce people and the Palouse region.',
    source: 'Appaloosa Horse Club',
    url: 'https://www.appaloosa.com/who-we-are',
  },
  'Akhal-Teke': {
    text: 'Akhal-Tekes have a long Central Asian history and are admired for endurance and, in some horses, a metallic-looking coat.',
    source: 'Akhal-Teke Association of America',
    url: 'https://akhal-teke.org/breed/',
  },
  'Platinum Akhal-Teke': {
    text: 'Akhal-Tekes have a long Central Asian history and are admired for endurance and, in some horses, a metallic-looking coat.',
    source: 'Akhal-Teke Association of America',
    url: 'https://akhal-teke.org/breed/',
  },
  'Golden Akhal-Teke': {
    text: 'Akhal-Tekes have a long Central Asian history and are admired for endurance and, in some horses, a metallic-looking coat.',
    source: 'Akhal-Teke Association of America',
    url: 'https://akhal-teke.org/breed/',
  },
  Clydesdale: {
    text: 'Clydesdales come from the Clydesdale district of Scotland, now called Lanarkshire.',
    source: 'Clydesdale Horse Society',
    url: 'https://clydesdalehorsesociety.com/breed-history',
  },
  Haflinger: {
    text: 'Haflingers are known for their golden coat and pale mane and tail.',
    source: 'American Haflinger Registry',
    url: 'https://haflingerhorse.org/',
  },
  'Shetland Pony': {
    text: 'Shetland ponies take their name from the Shetland Islands, north of mainland Scotland.',
    source: 'U.S. Equestrian Federation',
    url: 'https://www.usef.org/compete/breeds/shetland',
  },
  'Mushroom Shetland': {
    text: 'Shetland ponies take their name from the Shetland Islands, north of mainland Scotland.',
    source: 'U.S. Equestrian Federation',
    url: 'https://www.usef.org/compete/breeds/shetland',
  },
  'Norwegian Fjord': {
    text: 'Norwegian Fjord horses come from Norway and are known as a strong, versatile breed.',
    source: 'Norwegian Fjord Horse Registry',
    url: 'https://www.nfhr.com/catalog/index.php?breedstd=1',
  },
  "Przewalski's Horse": {
    text: 'Przewalski’s horses are a wild horse species native to Mongolia; conservation programs have returned them to the wild.',
    source: 'Smithsonian National Zoo',
    url: 'https://nationalzoo.si.edu/animals/przewalskis-horse',
  },
  'Black Marwari': {
    text: 'Marwari horses are an Indian breed known for their distinctive inward-curving ear tips.',
    source: 'Indian Horse Society of India',
    url: 'https://horseindian.in/marwaricharacter.htm',
  },
  'White Marwari': {
    text: 'Marwari horses are an Indian breed known for their distinctive inward-curving ear tips.',
    source: 'Indian Horse Society of India',
    url: 'https://horseindian.in/marwaricharacter.htm',
  },
  'Piebald Gypsy Vanner': {
    text: 'The Gypsy Vanner Horse Society began recording the breed in 1996.',
    source: 'Gypsy Vanner Horse Society',
    url: 'https://vanners.org/about/',
  },
  'Golden Gypsy Vanner': {
    text: 'The Gypsy Vanner Horse Society began recording the breed in 1996.',
    source: 'Gypsy Vanner Horse Society',
    url: 'https://vanners.org/about/',
  },
  'Silver Gypsy Vanner': {
    text: 'The Gypsy Vanner Horse Society began recording the breed in 1996.',
    source: 'Gypsy Vanner Horse Society',
    url: 'https://vanners.org/about/',
  },
  'Welsh Pony': {
    text: 'Welsh ponies and cobs come in four height sections and compete in many riding and driving disciplines.',
    source: 'U.S. Equestrian Federation',
    url: 'https://www.usef.org/compete/breeds/welsh-pony-cob',
  },
  'Dales Pony': {
    text: 'Dales ponies are a native British mountain breed valued for strength, stamina, and sure-footedness.',
    source: 'Dales Pony Society',
    url: 'https://www.dalespony.org/about-the-dales-pony/',
  },
  'Suffolk Punch': {
    text: 'The Suffolk Punch is a heavy horse breed from Suffolk, England, developed for farm work.',
    source: 'Suffolk Horse Society',
    url: 'https://suffolkhorsesociety.org.uk/about/about-the-suffolk-horse/',
  },
  'White Andalusian': {
    text: 'Andalusians originated in southern Spain; their natural movement has helped them excel in dressage.',
    source: 'U.S. Equestrian Federation',
    url: 'https://www.usef.org/compete/disciplines/andalusian-lusitano',
  },
  'Golden Lusitano': {
    text: 'Lusitanos originated in Portugal and, like Andalusians, have a long history on the Iberian Peninsula.',
    source: 'U.S. Equestrian Federation',
    url: 'https://www.usef.org/compete/disciplines/andalusian-lusitano',
  },
};

export function breedFact(name: string): BreedFact | undefined {
  return facts[name];
}
