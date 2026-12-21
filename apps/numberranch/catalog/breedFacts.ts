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
};

export function breedFact(name: string): BreedFact | undefined {
  return facts[name];
}
