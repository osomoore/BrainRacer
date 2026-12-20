/** New Reader wording for the Faery Tale birthday stories. */
export interface StarterBirthdayStage {
  title: string;
  success: string;
  retry: string;
}

export interface StarterBirthdayStory {
  title: string;
  intro: string;
  ending: string;
  stages: Record<string, StarterBirthdayStage>;
}

export const STARTER_BIRTHDAY_STORIES: Readonly<Record<string, StarterBirthdayStory>> = {
  cinderella: {
    title: 'Cinderella',
    intro: 'Help Cinderella get to the dance.',
    ending: 'Cinderella and the prince dance at the palace.',
    stages: {
      coach: { title: 'Grow the pumpkin', success: 'The pumpkin is a gold cart.', retry: 'The pumpkin is still small.' },
      journey: { title: 'Get to the palace', success: 'Cinderella gets to the palace in time.', retry: 'Cinderella is not at the palace.' },
      ball: { title: 'Dress for the dance', success: 'The door is open for the dance.', retry: 'The door to the dance is still shut.' },
    },
  },
  rapunzel: {
    title: 'Rapunzel',
    intro: 'Help Rapunzel get out of the tower.',
    ending: 'Rapunzel is free. She can pick flowers.',
    stages: {
      brambles: { title: 'Pass the thorns', success: 'The faery gets past the thorns.', retry: 'The thorns still block the way.' },
      window: { title: 'Reach the window', success: 'The faery gets to Rapunzel.', retry: 'Rapunzel is still up high.' },
      spell: { title: 'Break the spell', success: 'Rapunzel can climb down.', retry: 'The window is still shut.' },
    },
  },
  'snow-white': {
    title: 'Snow White',
    intro: 'Snow White is asleep. Help her wake up.',
    ending: 'Snow White wakes up. Her friends cheer!',
    stages: {
      cottage: { title: 'Find the door', success: 'The light shines on the door.', retry: 'The dark woods still hide the door.' },
      queen: { title: 'Pass the queen', success: 'The faery gets past the queen.', retry: 'The queen can see the faery.' },
      spell: { title: 'Wake Snow White', success: 'Snow White opens her eyes.', retry: 'Snow White is still fast asleep.' },
    },
  },
  'sleeping-beauty': {
    title: 'Sleeping Beauty',
    intro: 'All in the castle sleep. Help wake them up.',
    ending: 'The castle wakes. The roses bloom.',
    stages: {
      hedge: { title: 'Pass the thorn bush', success: 'The faery gets past the thorn bush.', retry: 'The thorn bush still blocks the path.' },
      entrance: { title: 'Open the gate', success: 'The castle gate is open.', retry: 'The gate is still shut.' },
      court: { title: 'Wake them up', success: 'The song wakes all in the castle.', retry: 'All in the castle are still asleep.' },
    },
  },
  jack: {
    title: 'Jack and the Bean Stalk',
    intro: 'Help Jack get the goose home.',
    ending: 'Jack gets home. The goose lays a gold egg.',
    stages: {
      clouds: { title: 'Get up to Jack', success: 'The faery gets up to Jack.', retry: 'Jack is still way up high.' },
      giant: { title: 'Sneak past the giant', success: 'Jack gets past. The giant is asleep.', retry: 'The giant can hear Jack.' },
      goose: { title: 'Carry the goose', success: 'The faery gets the goose home.', retry: 'The goose is too heavy to lift.' },
    },
  },
  'hansel-gretel': {
    title: 'Hansel and Gretel',
    intro: 'Help Hansel and Gretel get out of the sweet house.',
    ending: 'The kids get back with a faery friend.',
    stages: {
      house: { title: 'Find the door', success: 'The light shines on the way.', retry: 'The path is still dark.' },
      witch: { title: 'Sing to the witch', success: 'The witch falls asleep.', retry: 'The witch is still up.' },
      lock: { title: 'Open the door', success: 'The door is open.', retry: 'The door is still shut.' },
    },
  },
  mermaid: {
    title: 'The Little Mermaid',
    intro: 'Help the mermaid get her song back.',
    ending: 'The mermaid sings as fish swim by.',
    stages: {
      grotto: { title: 'Swim to the mermaid', success: 'The faery gets to the mermaid.', retry: 'The faery did not get to the mermaid.' },
      cavern: { title: 'Find the shell', success: 'The light shines on the shell.', retry: 'It is too dark to see the shell.' },
      shell: { title: 'Open the shell and sing', success: 'The shell is open. The mermaid sings.', retry: 'The mermaid still has no voice.' },
    },
  },
  'snow-queen': {
    title: 'The Snow Queen',
    intro: 'Help Gerda get Kai back home.',
    ending: 'Kai and Gerda hug. Flowers grow in the snow.',
    stages: {
      storm: { title: 'Stay warm', success: 'Gerda and the faery get past the snow.', retry: 'It is too cold to go on.' },
      door: { title: 'Open the ice door', success: 'The ice melts. The door is open.', retry: 'The ice is still in the way.' },
      kai: { title: 'Sing for Kai', success: 'Kai can hear the song. He knows Gerda.', retry: 'Kai is still under the spell.' },
    },
  },
  'beauty-beast': {
    title: 'Beauty and the Beast',
    intro: 'Help Belle save the Beast in time.',
    ending: 'The Beast is free. The roses bloom.',
    stages: {
      castle: { title: 'Get to the palace', success: 'Belle gets there in time.', retry: 'Belle is not at the palace.' },
      beast: { title: 'Calm the Beast', success: 'The song helps the Beast feel calm.', retry: 'The Beast is still upset.' },
      rose: { title: 'Break the rose spell', success: 'The Beast is a prince.', retry: 'The spell is still on the rose.' },
    },
  },
  thumbelina: {
    title: 'Thumbelina',
    intro: 'Help Thumbelina get to the flower dance.',
    ending: 'Thumbelina gets new wings. They all dance.',
    stages: {
      lily: { title: 'Reach the lily pad', success: 'The faery gets to Thumbelina.', retry: 'Thumbelina is still on the lily pad.' },
      safety: { title: 'Carry Thumbelina', success: 'The faery and Thumbelina get to the flowers.', retry: 'Thumbelina is too heavy to lift.' },
      celebration: { title: 'Join the flower dance', success: 'They dance and give Thumbelina wings.', retry: 'It is not time to dance.' },
    },
  },
};
