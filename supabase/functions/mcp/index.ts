// Manually maintained MCP backend.
// supabase function: mcp
// Bundled from src/lib/mcp/index.ts by @lovable.dev/mcp-js.
// src/lib/mcp/index.ts
import { auth, defineMcp } from "npm:@lovable.dev/mcp-js@0.24.0";

// src/lib/mcp/tools/list-categories.ts
import { defineTool } from "npm:@lovable.dev/mcp-js@0.24.0";
import { z } from "npm:zod@^4.4.3";

// src/data/curriculum/index.ts
import { meetsTier } from "npm:@/lib/tiers";

// src/data/curriculum/types.ts
var yt = (id) => `https://www.youtube.com/embed/${id}`;

// src/data/curriculum/technology.ts
var technology = {
  id: "technology",
  title: "Technology",
  emoji: "\u{1F4BB}",
  description: "Learn to build websites, games, apps and other digital tools.",
  icon: "Monitor",
  color: "hsl(var(--accent-blue))",
  branches: [
    {
      id: "web-development",
      title: "Web Development",
      emoji: "\u{1F4BB}",
      tagline: "Build your own websites",
      description: "Start with a simple HTML page, then learn how to style it and add interaction.",
      searchKeywords: ["website", "web", "html", "css", "javascript", "frontend", "site"],
      featured: true,
      projectArc: {
        projectName: "Your live about-me website",
        promise: "By mission 5 you'll have a personal website, styled and interactive, published at a real URL you can share with anyone.",
        whatsNext: [
          "Add a projects page and link it from your about-me site",
          "Rebuild a small business's site as a portfolio piece",
          "Learn a framework like React to build multi-page sites faster"
        ]
      },
      lessons: [
        {
          id: "web-1",
          title: "Decode Your First Website",
          mission: "Pull apart 3 real websites to see the HTML, CSS and JavaScript inside them.",
          description: "Peek under the hood of real sites.",
          intro: "Most modern web pages use HTML for structure, CSS for appearance and JavaScript for interaction. A text editor and browser are enough to build your first page.",
          whyItMatters: "You're about to build your own site, so you first need to see how real ones are put together. This mission trains your eye to spot structure, style and behaviour before you write a single line yourself.",
          outcome: "A short list of 3 design choices you want to copy in your own site.",
          videoUrl: yt("s0RI4IXKE_o"),
          challenge: "Open any 3 websites you use daily. Right-click \u2192 Inspect on each. Note one thing each does well in layout or design.",
          builderTip: "Right-click a page and choose Inspect in Chrome. DevTools lets you examine its HTML and CSS.",
          builderTips: [
            "Toggle 'Device Toolbar' in DevTools to see how sites adapt to phone screens.",
            "Try editing text or colours in the Elements panel. Refresh the page to undo your local changes."
          ],
          mistakes: [
            "Only looking at design and ignoring the underlying HTML structure.",
            "Trying to recreate a large site before learning the basics. Start with one simple page."
          ],
          skills: ["Reading HTML structure", "Using browser DevTools"],
          resources: [
            { label: "MDN: How the web works", url: "https://developer.mozilla.org/en-US/docs/Learn/Getting_started_with_the_web/How_the_Web_works" },
            { label: "Chrome DevTools docs", url: "https://developer.chrome.com/docs/devtools/" }
          ],
          reflection: "Which of the 3 sites had the cleanest structure when you inspected it, and why?",
          nextTeaser: "Next you'll stop inspecting other people's sites and write your very first live web page.",
          tools: ["Chrome or Edge browser"],
          difficulty: "Starter",
          duration: "~8 min"
        },
        {
          id: "web-2",
          title: "Build Your First Live Web Page",
          mission: "Write and open a real HTML page about yourself in under 10 minutes.",
          description: "Write your first webpage.",
          intro: "HTML uses tags such as <h1> for the main heading and <p> for a paragraph. Save your file as index.html and open it in a browser.",
          whyItMatters: "This is the foundation of the site you'll style, animate and publish over the next four missions. Everything you add later builds directly on top of this page.",
          outcome: "A working about-me.html page with a heading, paragraph and image.",
          videoUrl: yt("salY_Sm6mv4"),
          challenge: "Create about-me.html with a heading, a paragraph about you, and one image. Open it in your browser.",
          builderTip: "Use VS Code (free) with the 'Live Server' extension to see changes instantly as you type.",
          builderTips: [
            "Name your file exactly index.html if you want it to load automatically later on hosting services.",
            "Keep your image in the same folder as your HTML file so the link doesn't break."
          ],
          mistakes: [
            "Forgetting closing tags, which can break the whole page's layout.",
            "Using an absolute file path for images instead of a relative one."
          ],
          skills: ["HTML structure", "Basic file management"],
          resources: [
            { label: "MDN: HTML basics", url: "https://developer.mozilla.org/en-US/docs/Learn/HTML/Introduction_to_HTML" },
            { label: "VS Code download", url: "https://code.visualstudio.com/" }
          ],
          reflection: "What was the trickiest part of getting your page to look the way you wanted?",
          nextTeaser: "Next, you'll take this plain page and give it real colour, fonts and layout with CSS.",
          tools: ["VS Code or Notepad", "Web browser"],
          difficulty: "Starter",
          duration: "~10 min"
        },
        {
          id: "web-3",
          title: "Style Your Page With CSS",
          mission: "Restyle your about-me page with colours, fonts and layout using CSS.",
          description: "Add colour, fonts and layout.",
          intro: "CSS controls the appearance of a page, including colours, fonts and spacing. Change one property at a time and see what happens in the browser.",
          whyItMatters: "The plain page you built last mission works, but it doesn't look like 'you' yet. Styling it now turns a bare structure into something you'd be proud to share.",
          outcome: "Your about-me page redesigned with custom colours, fonts and spacing.",
          videoUrl: yt("OEV8gMkCHXQ"),
          challenge: "Add a <style> block to about-me.html. Change the background colour, font, and heading colour.",
          builderTip: "Use coolors.co to grab a free matching colour palette in seconds.",
          builderTips: [
            "Use Google Fonts to pick a free custom font instead of the browser default.",
            "Change one CSS property at a time so you always know what caused a change."
          ],
          mistakes: [
            "Writing styles directly in the HTML tag instead of a stylesheet, making the page messy.",
            "Picking clashing colours \u2014 test with a palette generator instead of guessing."
          ],
          skills: ["CSS layout", "Colour and typography basics"],
          resources: [
            { label: "MDN: CSS first steps", url: "https://developer.mozilla.org/en-US/docs/Learn/CSS/First_steps" },
            { label: "Coolors palette generator", url: "https://coolors.co/" },
            { label: "Google Fonts", url: "https://fonts.google.com/" }
          ],
          reflection: "Does your page now feel like it represents you? What would you still change?",
          nextTeaser: "Next you'll add a button that actually reacts when someone clicks it, using JavaScript.",
          tools: ["VS Code", "Web browser"],
          difficulty: "Builder",
          duration: "~10 min"
        },
        {
          id: "web-4",
          title: "Make Your Page Interactive",
          mission: "Add a button to your page that reacts when clicked using JavaScript.",
          description: "Make your page react to clicks.",
          intro: "JavaScript lets a page respond to clicks, update content and check form inputs. Start with a button that changes a line of text when you click it.",
          whyItMatters: "Your styled page looks great but is still static. Adding one working button proves you can make a page respond to people \u2014 the same skill behind every form, game and app feature.",
          outcome: "A page with a working button that greets you by name.",
          videoUrl: yt("DHjqpvDnNGE"),
          challenge: "Add a button to your page that shows an alert with your name when clicked.",
          builderTip: "Keep DevTools Console open (F12) \u2014 it shows JavaScript errors instantly so you can fix them fast.",
          builderTips: [
            "Give your button an id so JavaScript can find it easily with getElementById.",
            "Test in small steps \u2014 get the click detected first, then worry about what it does."
          ],
          mistakes: [
            "Linking the JavaScript file above the HTML button, so the script runs before the button exists.",
            "Misspelling the id between HTML and JavaScript, causing silent failures."
          ],
          skills: ["JavaScript basics", "DOM events", "Debugging with the console"],
          resources: [
            { label: "MDN: JavaScript first steps", url: "https://developer.mozilla.org/en-US/docs/Learn/JavaScript/First_steps" },
            { label: "MDN: addEventListener", url: "https://developer.mozilla.org/en-US/docs/Web/API/EventTarget/addEventListener" }
          ],
          reflection: "What did seeing your button actually work make you want to build next?",
          nextTeaser: "Final mission: take this finished page live with a real, shareable URL.",
          tools: ["VS Code", "Web browser"],
          difficulty: "Builder",
          duration: "~12 min",
          premium: true
        },
        {
          id: "web-5",
          title: "Publish Your Site to the World",
          mission: "Deploy your finished page live and share the real URL with a friend.",
          description: "Put your site online for free.",
          intro: "A website only counts once someone else can visit it. Netlify Drop turns a folder into a live URL in seconds \u2014 no hosting fees, no card required. This is the moment your project becomes real.",
          whyItMatters: "You've built, styled and animated this page across four missions \u2014 this is the payoff. Publishing it turns a personal file into something real people anywhere can open.",
          outcome: "A live public URL for your site that anyone can open.",
          videoUrl: yt("0P53S34zm44"),
          challenge: "Deploy your about-me page using Netlify Drop (drag and drop). Share the link with one friend.",
          builderTip: "Netlify Drop needs zero sign-up for your first deploy \u2014 just drag your folder onto the page.",
          builderTips: [
            "Double-check your image and file paths are relative before deploying, or they'll break online.",
            "Save the Netlify link somewhere permanent \u2014 you'll want it for job or school applications."
          ],
          mistakes: [
            "Uploading the wrong folder and getting a blank page.",
            "Forgetting to actually share the link \u2014 a live site nobody sees doesn't build your reputation."
          ],
          skills: ["Web deployment", "Sharing a finished project"],
          resources: [
            { label: "Netlify Drop", url: "https://app.netlify.com/drop" },
            { label: "MDN: Publishing your website", url: "https://developer.mozilla.org/en-US/docs/Learn_web_development/Howto/Tools_and_setup/Using_GitHub_pages" }
          ],
          reflection: "How did it feel seeing your own site open on someone else's phone or laptop?",
          nextTeaser: "With a live site now published, you can keep growing it into a full portfolio with more pages and projects.",
          tools: ["Netlify Drop (free)"],
          difficulty: "Advanced",
          duration: "~10 min",
          premium: true
        }
      ]
    },
    {
      id: "game-development",
      title: "Game Development",
      emoji: "\u{1F3AE}",
      tagline: "Build your own games",
      description: "Build a small playable game. You can start in your browser without installing a game engine.",
      searchKeywords: ["game", "games", "unity", "scratch", "play", "gaming", "indie"],
      featured: true,
      projectArc: {
        projectName: "Your first shipped game",
        promise: "By mission 5 you'll go from a game idea on paper to a real, playable game published on itch.io that anyone can play.",
        whatsNext: [
          "Rebuild your Scratch prototype properly inside Unity",
          "Add sound, art and a scoring system to your published game",
          "Enter a free beginner game jam to build something new on a deadline"
        ]
      },
      lessons: [
        {
          id: "game-1",
          title: "Scope Your First Game Idea",
          mission: "Pick 3 classic games you could realistically rebuild as a beginner.",
          description: "Understand how indie games are built.",
          intro: "Most games \u2014 even huge ones \u2014 start with one person, one idea, and a free tool like Scratch, GDevelop or Godot. The hard part isn't the engine; it's finishing something tiny. Aim small first.",
          whyItMatters: "Before you touch any tool, you need a realistic target. Picking small, clonable games now means you'll actually finish something in the missions ahead instead of getting stuck on a huge idea.",
          outcome: "A shortlist of 3 simple games you could clone this week.",
          videoUrl: yt("_eK26atXTds"),
          challenge: "List 3 simple games you'd like to recreate (Pong, Snake, Flappy Bird, etc.)",
          builderTip: "Search '[game name] clone tutorial' on YouTube \u2014 someone has already built exactly what you want to make.",
          builderTips: [
            "Pick games with one main action (jump, dodge, match) \u2014 they're easiest to clone first.",
            "Write down why each game is fun, not just what it looks like."
          ],
          mistakes: [
            "Choosing a game far too complex for a first project (open-world, multiplayer, etc.).",
            "Focusing on graphics instead of the core gameplay idea."
          ],
          skills: ["Game scoping", "Breaking down a game into simple parts"],
          resources: [
            { label: "Godot Engine docs", url: "https://docs.godotengine.org/en/stable/" },
            { label: "GDevelop (free, no-code)", url: "https://gdevelop.io/" }
          ],
          reflection: "Which of your 3 game ideas feels the most realistic to finish this week, and why?",
          nextTeaser: "Next you'll build your first playable prototype with zero code using Scratch.",
          tools: ["Notes app"],
          difficulty: "Starter",
          duration: "~8 min"
        },
        {
          id: "game-2",
          title: "Build a Playable Game With Zero Code",
          mission: "Make a sprite move on screen using drag-and-drop blocks in Scratch.",
          description: "Build a playable game with zero code.",
          intro: "Scratch is drag-and-drop coding in your browser \u2014 no download, no setup. It's what MIT uses to teach programming. You'll have something playable in under 10 minutes.",
          whyItMatters: "You picked your game ideas last mission \u2014 now you turn one into something you can actually press play on. This is your first real, playable prototype.",
          outcome: "A Scratch project where a character moves with arrow keys.",
          videoUrl: yt("jXUZaf5D12A"),
          challenge: "Go to scratch.mit.edu and make a sprite move when you press arrow keys.",
          builderTip: "Scratch's 'Remix' button lets you open anyone's project and study exactly how they built it.",
          builderTips: [
            "Use the 'if key pressed' block combined with 'change x/y by' for smooth movement.",
            "Save your project often \u2014 Scratch doesn't always autosave in every browser."
          ],
          mistakes: [
            "Stacking blocks in the wrong order so nothing happens when you press play.",
            "Forgetting to put movement code inside a 'forever' loop."
          ],
          skills: ["Visual/block-based coding", "Game logic basics"],
          resources: [
            { label: "Scratch", url: "https://scratch.mit.edu/" },
            { label: "Scratch tutorials (official)", url: "https://scratch.mit.edu/ideas" }
          ],
          reflection: "What was the moment your sprite first moved the way you wanted?",
          nextTeaser: "Next you'll figure out exactly what makes your game fun to keep playing \u2014 its core loop.",
          tools: ["scratch.mit.edu (free)"],
          difficulty: "Starter",
          duration: "~10 min"
        },
        {
          id: "game-3",
          title: "Design Your Game's Core Loop",
          mission: "Define the one core action that will make your game fun to repeat.",
          description: "What makes a game actually fun.",
          intro: "Great games aren't about graphics \u2014 they're about one core loop that feels good to repeat: jump-and-land, shoot-and-hit, match-and-clear. Nail the loop before adding more code.",
          whyItMatters: "Your Scratch prototype moves, but movement alone isn't a game. This mission defines exactly what will make it fun, which is what you'll actually build in a real engine next.",
          outcome: "A one-sentence core loop description for your own game idea.",
          videoUrl: yt("216_5nu4aVQ"),
          challenge: "Pick your favourite game. Write down its core loop in one sentence. Then write one for your own idea.",
          builderTip: "Test your loop on paper first \u2014 sketch what happens in the first 10 seconds of play.",
          builderTips: [
            "If you can't describe your loop in one sentence, it's probably too complicated for now.",
            "Ask a friend to read your loop description and guess if it sounds fun \u2014 that's a fast gut-check."
          ],
          mistakes: [
            "Designing a loop around a story or graphics instead of a repeatable action.",
            "Making the loop too complex to build in a beginner engine."
          ],
          skills: ["Game design thinking", "Simplifying an idea to its core"],
          resources: [
            { label: "Godot Engine docs", url: "https://docs.godotengine.org/en/stable/" }
          ],
          reflection: "Would you actually want to keep playing your own core loop 10 times in a row?",
          nextTeaser: "Next you'll install Unity, the real engine you'll use to build this loop properly.",
          tools: ["Notes app"],
          difficulty: "Builder",
          duration: "~10 min"
        },
        {
          id: "game-4",
          title: "Open a Real Game Engine",
          mission: "Install Unity and open your first 2D project inside it.",
          description: "Tour the engine real games are built in.",
          intro: "Unity powers games on Play Store, Steam and consoles, and it's free for beginners. The interface looks intimidating at first \u2014 this mission just gets you inside and comfortable.",
          whyItMatters: "Scratch got your idea moving, but Unity is where you'll actually build and eventually publish your game. This mission is just about getting comfortable in the real tool.",
          outcome: "An open, empty 2D Unity project on your machine.",
          videoUrl: yt("IlKaB1etrik"),
          challenge: "Download Unity Hub (free). Create a new 2D project. Just open it and look around.",
          builderTip: "Unity Learn has free official tutorials matched to whatever version you install.",
          builderTips: [
            "Install the LTS (Long Term Support) version of Unity \u2014 it's the most stable for beginners.",
            "Don't panic at the number of panels \u2014 you'll only need Scene, Hierarchy and Inspector at first."
          ],
          mistakes: [
            "Installing the wrong Unity version that doesn't match your tutorial.",
            "Trying to learn every panel at once instead of just exploring."
          ],
          skills: ["Game engine navigation", "Project setup"],
          resources: [
            { label: "Unity Hub download", url: "https://unity.com/download" },
            { label: "Unity Learn (free)", url: "https://learn.unity.com/" }
          ],
          reflection: "What part of the Unity interface felt the most familiar coming from Scratch?",
          nextTeaser: "Final mission: publish a real game to itch.io and see how solo developers launch their work.",
          tools: ["Unity Hub (free)"],
          difficulty: "Advanced",
          duration: "~15 min",
          premium: true
        },
        {
          id: "game-5",
          title: "Ship Your Game to Real Players",
          mission: "Publish a game page on itch.io and see how solo devs launch their work.",
          description: "Put your game online for free.",
          intro: "A game becomes real once someone else plays it. itch.io lets you publish free browser games instantly, no approval process. One link, one friend playing \u2014 that's your first shipped game.",
          whyItMatters: "You've scoped an idea, prototyped it, defined its core loop and opened a real engine \u2014 this final mission is about learning how solo developers actually get their work in front of players.",
          outcome: "A live itch.io account and a sense of how to publish your own game later.",
          videoUrl: yt("c2T7GOXR8xo"),
          challenge: "Create a free itch.io account. Browse 3 indie games made by solo developers and note what you like.",
          builderTip: "itch.io lets you set your game price to 'free or donate' \u2014 great for your first release.",
          builderTips: [
            "Look at how solo devs write their game page description \u2014 copy that structure for your own later.",
            "Note the file formats (web, Windows, etc.) each game supports so you know what to aim for."
          ],
          mistakes: [
            "Waiting until a game feels 'perfect' before ever publishing anything.",
            "Ignoring the game page description \u2014 it's often what gets someone to click play."
          ],
          skills: ["Publishing a game", "Studying successful indie projects"],
          resources: [
            { label: "itch.io", url: "https://itch.io/" },
            { label: "Godot Engine docs", url: "https://docs.godotengine.org/en/stable/" }
          ],
          reflection: "Which indie game page made you want to click 'play' the most, and why?",
          nextTeaser: "With the fundamentals down, you can now rebuild your Scratch prototype properly inside Unity and publish it for real.",
          tools: ["itch.io (free)"],
          difficulty: "Advanced",
          duration: "~10 min",
          premium: true
        }
      ]
    },
    {
      id: "app-development",
      title: "App Development",
      emoji: "\u{1F4F1}",
      tagline: "Build phone apps",
      description: "Explore how to build apps for Android and iPhone from a shared codebase.",
      searchKeywords: ["app", "mobile", "phone", "android", "ios", "flutter", "react native"],
      featured: true,
      projectArc: {
        projectName: "Your first working phone app",
        promise: "By mission 5 you'll have a real, working app installed and running on a friend's phone \u2014 not just on your laptop.",
        whatsNext: [
          "Add a database so your app remembers data between uses",
          "Publish your app properly to the Google Play Store",
          "Rebuild a second, more ambitious app idea using what you now know"
        ]
      },
      lessons: [
        {
          id: "app-1",
          title: "Try a Real App Built Like Yours Will Be",
          mission: "Install and explore an app built with the exact tool you're about to learn.",
          description: "Understand what you're about to build.",
          intro: "An app is a program that runs on a phone. Flutter lets you build one app that runs on both Android and iPhone \u2014 no need to learn two languages. It's the friendliest way to start.",
          whyItMatters: "Before installing anything, you should feel what a Flutter app is actually like to use. This gives you a real target to aim for as you build your own over the next four missions.",
          outcome: "Hands-on familiarity with what a Flutter-built app feels like.",
          videoUrl: yt("lHhRhPV--G0"),
          challenge: "Search the Play Store for 'Flutter Gallery'. Install it and tap around \u2014 every screen there is built with Flutter.",
          builderTip: "Flutter's official gallery app is open-source \u2014 you can read its code later for free.",
          builderTips: [
            "Notice how smooth transitions and animations feel \u2014 that's a Flutter strength you'll get for free.",
            "Compare it mentally to a native app you use daily; most people can't tell the difference."
          ],
          mistakes: [
            "Assuming apps built with a single codebase must feel clunky \u2014 modern Flutter apps often don't.",
            "Skipping this exploration step and jumping straight to installing tools."
          ],
          skills: ["Evaluating app UX", "Understanding cross-platform tools"],
          resources: [
            { label: "Flutter official docs", url: "https://docs.flutter.dev/" },
            { label: "Flutter showcase apps", url: "https://flutter.dev/showcase" }
          ],
          reflection: "What surprised you most about how smooth or native the app felt?",
          nextTeaser: "Next you'll install the actual Flutter toolkit you'll use to build your own app.",
          tools: ["Android phone or emulator"],
          difficulty: "Starter",
          duration: "~8 min"
        },
        {
          id: "app-2",
          title: "Set Up Your App-Building Toolkit",
          mission: "Install Flutter and confirm your setup works with flutter doctor.",
          description: "Install the tools you'll use forever.",
          intro: "Setup is the hardest part of app development \u2014 once Flutter is installed, everything else moves faster. You need the Flutter SDK plus Android Studio. It takes time once, then never again.",
          whyItMatters: "You've seen what's possible with Flutter \u2014 now you need the actual toolkit installed before you can build anything of your own in the next mission.",
          outcome: "A working Flutter install verified by flutter doctor.",
          videoUrl: yt("1ukSR1GRtMU"),
          challenge: "Install Flutter and run `flutter doctor` in the terminal. Aim to see at least one green checkmark.",
          builderTip: "Run `flutter doctor` again anytime something breaks \u2014 it tells you exactly what's missing.",
          builderTips: [
            "Set aside real time for this \u2014 installs can take 20\u201340 minutes depending on your internet.",
            "If Android Studio setup fails, restart your computer before troubleshooting further."
          ],
          mistakes: [
            "Skipping `flutter doctor` and assuming the install worked.",
            "Giving up after the first error instead of reading exactly what it says is missing."
          ],
          skills: ["Developer environment setup", "Reading terminal output"],
          resources: [
            { label: "Flutter install guide", url: "https://docs.flutter.dev/get-started/install" },
            { label: "Android Studio", url: "https://developer.android.com/studio" }
          ],
          reflection: "What was the first checkmark you got, and what's still missing?",
          nextTeaser: "Next you'll use this setup to build and instantly update your first real widget.",
          tools: ["Flutter SDK (free)", "Android Studio (free)"],
          difficulty: "Starter",
          duration: "~15 min"
        },
        {
          id: "app-3",
          title: "Build and Hot-Reload Your First Widget",
          mission: "Change your app's default text to your own name and see it update live.",
          description: "The Lego-block thinking behind Flutter.",
          intro: "Everything in Flutter is a 'widget' \u2014 text, buttons, layouts \u2014 combined like Lego blocks. It sounds abstract until you build one, then it clicks fast.",
          whyItMatters: "With Flutter installed, this is your first real edit inside it. Seeing your own name appear instantly is proof your whole setup works, and it's the same skill you'll use to build a full app next.",
          outcome: "A running Flutter app displaying your own name.",
          videoUrl: yt("W1pNjxmNHNQ"),
          challenge: "Create a new Flutter project. Change the default text to your own name and hot-reload it.",
          builderTip: "Hot reload (press 'r' in terminal, or save the file) updates your app in under a second \u2014 use it constantly.",
          builderTips: [
            "Keep the app running in an emulator while you edit so you see hot reload happen live.",
            "Try changing a colour or font size next, just to get comfortable editing widgets."
          ],
          mistakes: [
            "Doing a full restart every time instead of using hot reload, which wastes time.",
            "Editing the wrong widget file and wondering why nothing changes."
          ],
          skills: ["Flutter widgets", "Hot reload workflow"],
          resources: [
            { label: "Flutter widgets intro", url: "https://docs.flutter.dev/ui/widgets-intro" }
          ],
          reflection: "How did hot reload change the way you experiment with code compared to writing HTML?",
          nextTeaser: "Next you'll combine widgets like these into one full, real working app.",
          tools: ["VS Code", "Flutter SDK"],
          difficulty: "Builder",
          duration: "~12 min"
        },
        {
          id: "app-4",
          title: "Build One Real, Working App",
          mission: "Build a small but complete app: a calculator, tip-splitter, or BMI tool.",
          description: "From single screen to multi-screen app.",
          intro: "Stitching widgets, screens and a bit of logic together teaches you 80% of what real production apps use. Pick one small idea and finish it \u2014 ugly is fine, finished is what matters.",
          whyItMatters: "You now know how widgets work individually \u2014 this mission is where you combine them into a complete, functioning app, the exact thing you'll hand to a friend in the final mission.",
          outcome: "A working single-feature app you built end-to-end.",
          videoUrl: yt("drSyOMgIFEQ"),
          challenge: "Pick ONE small idea (calculator, tip splitter, BMI tool). Build it \u2014 even if it's ugly.",
          builderTip: "Use ChatGPT to explain any error message you don't understand \u2014 paste it exactly as shown.",
          builderTips: [
            "Build the logic first with plain numbers before worrying about styling.",
            "Test edge cases like empty inputs or zero \u2014 that's where most beginner apps break."
          ],
          mistakes: [
            "Trying to add too many features before finishing the core function.",
            "Spending too long on visual polish before the app even works."
          ],
          skills: ["App logic", "State management basics", "Debugging"],
          resources: [
            { label: "Flutter cookbook (recipes)", url: "https://docs.flutter.dev/cookbook" },
            { label: "ChatGPT", url: "https://chatgpt.com/" }
          ],
          reflection: "What was the hardest bug you fixed, and how did you figure it out?",
          nextTeaser: "Final mission: get this exact app running on a real friend's phone.",
          tools: ["VS Code", "Flutter SDK", "ChatGPT (free)"],
          difficulty: "Builder",
          duration: "~15 min",
          premium: true
        },
        {
          id: "app-5",
          title: "Get Your App on a Real Phone",
          mission: "Build a release APK and get a friend to install and use your app.",
          description: "From your laptop to a real phone.",
          intro: "An app you never share is just practice. Getting it onto a friend's phone as a test APK changes everything. Later you can publish to Play Store for a small one-time fee.",
          whyItMatters: "You built a real, working app last mission \u2014 this is the moment it stops being 'practice' and becomes something a real person outside your laptop actually uses.",
          outcome: "Your app installed and running on someone else's phone.",
          videoUrl: yt("1xipg02Wu8s"),
          challenge: "Build a release APK with `flutter build apk`. Send it to one friend on WhatsApp and have them install it.",
          builderTip: "Rename your APK before sending \u2014 WhatsApp sometimes blocks generic filenames like app-release.apk.",
          builderTips: [
            "Warn your friend they'll need to allow 'install from unknown sources' for a test APK.",
            "Ask them for honest feedback on what confused them \u2014 that's your first real user research."
          ],
          mistakes: [
            "Sending a debug build instead of a release build, which can be slower or larger.",
            "Not testing the APK yourself on a spare device before sending it out."
          ],
          skills: ["App builds and packaging", "Getting real user feedback"],
          resources: [
            { label: "Flutter: build and release APK", url: "https://docs.flutter.dev/deployment/android" }
          ],
          reflection: "What did your friend say about your app that you hadn't noticed yourself?",
          nextTeaser: "With one app shipped, you're ready to add real data storage or publish properly to the Play Store.",
          tools: ["Flutter SDK", "WhatsApp"],
          difficulty: "Advanced",
          duration: "~15 min",
          premium: true
        }
      ]
    },
    {
      id: "ai-automation",
      title: "AI & Automation",
      emoji: "\u{1F916}",
      tagline: "Use AI to do real work",
      description: "Practise using AI tools to automate small tasks and check the quality of their output.",
      searchKeywords: ["ai", "chatgpt", "automation", "claude", "gpt", "artificial intelligence"],
      featured: true,
      projectArc: {
        projectName: "Your personal AI workflow",
        promise: "By mission 5 you'll have a working automation, a library of strong prompts, and a plan to turn AI skills into real income.",
        whatsNext: [
          "Chain multiple Zaps together into a full automated workflow",
          "Learn basic prompt engineering techniques for images and code",
          "Land your first paying client for an AI-powered service"
        ]
      },
      lessons: [
        {
          id: "ai-1",
          title: "Get a Real Answer From AI Today",
          mission: "Use ChatGPT to explain something you genuinely want to learn right now.",
          description: "Understand the tool you're about to use.",
          intro: "AI tools like ChatGPT predict the next likely word from patterns in huge amounts of text \u2014 not magic. Knowing this changes how you use them: clearer instructions in, better answers out.",
          whyItMatters: "Everything in this branch \u2014 better prompts, automations, paid services \u2014 depends on you actually understanding what AI is and isn't. This mission gets you your first genuinely useful answer.",
          outcome: "One real, useful answer from AI on a topic you chose.",
          videoUrl: yt("xs3ZyXX7dX0"),
          challenge: "Open ChatGPT (free). Ask it to explain something you actually want to learn today.",
          builderTip: "Ask ChatGPT to 'explain like I'm new to this' if the first answer feels too technical.",
          builderTips: [
            "Ask a follow-up question if the first answer isn't quite right \u2014 AI chats build on context.",
            "Try the same question in two different ways and compare which answer helps more."
          ],
          mistakes: [
            "Assuming every AI answer is automatically correct without double-checking facts.",
            "Asking a vague question and getting frustrated with a vague answer."
          ],
          skills: ["Basic AI literacy", "Asking clear questions"],
          resources: [
            { label: "ChatGPT", url: "https://chatgpt.com/" }
          ],
          reflection: "What real problem did AI just help you understand better?",
          nextTeaser: "Next you'll learn the exact formula that turns a weak prompt into a great one.",
          tools: ["ChatGPT (free)"],
          difficulty: "Starter",
          duration: "~8 min"
        },
        {
          id: "ai-2",
          title: "Write a Prompt Like a Pro",
          mission: "Rewrite one weak prompt into a strong one and compare the two answers.",
          description: "The formula behind every great AI answer.",
          intro: "A weak prompt gets a weak answer. A strong prompt sets a role, a task, a format and a constraint. That formula alone puts you ahead of most AI users.",
          whyItMatters: "You got a useful answer last mission, but this is where you learn to get great answers on demand \u2014 the skill behind every AI task you'll do from here on.",
          outcome: "Two AI answers side by side \u2014 proof that better prompts win.",
          videoUrl: yt("_wPTAeZLd7c"),
          challenge: "Rewrite one bad prompt using: role + task + format + constraint. Compare both answers.",
          builderTip: "Save your best prompts in a notes app \u2014 reuse and tweak them instead of starting from scratch each time.",
          builderTips: [
            "Give AI a specific audience (e.g. 'explain to a 14-year-old') to instantly sharpen the answer.",
            "Ask for a specific format like a table or bullet list to make answers easier to use."
          ],
          mistakes: [
            "Writing prompts as vague requests instead of clear instructions.",
            "Forgetting to specify a format, so answers come back messier than needed."
          ],
          skills: ["Prompt engineering basics", "Comparing outputs critically"],
          resources: [
            { label: "OpenAI prompt engineering guide", url: "https://platform.openai.com/docs/guides/prompt-engineering" }
          ],
          reflection: "How much better was your second answer compared to the first?",
          nextTeaser: "Next you'll put strong prompting to work by automating one real task from your week.",
          tools: ["ChatGPT (free)"],
          difficulty: "Starter",
          duration: "~10 min"
        },
        {
          id: "ai-3",
          title: "Automate One Weekly Task With AI",
          mission: "Hand off one repetitive weekly task to AI and get back your first draft.",
          description: "Practical, daily ways to use AI.",
          intro: "AI shines at boring tasks: summarising notes, drafting emails, planning your week. Pick one recurring task, let AI produce a first draft, then you edit and stay in control.",
          whyItMatters: "Now that you can write strong prompts, this mission proves AI can save you real time on something you already do every week \u2014 setting you up for full automation next.",
          outcome: "One real weekly task completed faster with an AI-drafted result.",
          videoUrl: yt("Qc6pdR8BhFA"),
          challenge: "Pick one repetitive task this week (notes, emails, planning). Use AI to do it.",
          builderTip: "Give AI an example of your own writing style first \u2014 it'll match your tone much better.",
          builderTips: [
            "Always review and lightly edit AI drafts before sending \u2014 never send them unread.",
            "Reuse the same prompt each week and refine it slightly each time."
          ],
          mistakes: [
            "Sending AI-written messages without checking them for mistakes or wrong tone.",
            "Trying to automate a task that actually needs a personal, human touch."
          ],
          skills: ["Task automation thinking", "Editing AI output"],
          resources: [
            { label: "ChatGPT", url: "https://chatgpt.com/" }
          ],
          reflection: "How much time did AI actually save you on this task?",
          nextTeaser: "Next you'll build a real automation that keeps running even when you're not there.",
          tools: ["ChatGPT (free)"],
          difficulty: "Builder",
          duration: "~10 min"
        },
        {
          id: "ai-4",
          title: "Build an Automation That Runs Without You",
          mission: "Create and switch on one live Zapier automation connecting two apps.",
          description: "Make apps work for you.",
          intro: "Tools like Zapier connect apps so they act automatically \u2014 like saving email attachments straight to Drive. No code needed. One automation can save you hours every month.",
          whyItMatters: "You've been using AI to draft things by hand \u2014 this mission takes it further, setting up something that keeps saving you time even after you close your laptop.",
          outcome: "A live, working Zap running in the background for you.",
          videoUrl: yt("JtdUgJGI_Oo"),
          challenge: "Sign up for Zapier free. Build one Zap (even a trivial one) and turn it on.",
          builderTip: "Start with Zapier's pre-built templates \u2014 they're faster to launch than building from scratch.",
          builderTips: [
            "Test your Zap with a real trigger to confirm it actually works before relying on it.",
            "Check Zapier's task limit on the free tier so your automation doesn't quietly stop."
          ],
          mistakes: [
            "Building a Zap and forgetting to turn it on.",
            "Connecting the wrong accounts, so the automation runs but on the wrong data."
          ],
          skills: ["No-code automation", "Connecting apps together"],
          resources: [
            { label: "Zapier", url: "https://zapier.com/" },
            { label: "Zapier templates", url: "https://zapier.com/apps" }
          ],
          reflection: "What repetitive task in your life could this same idea eliminate next?",
          nextTeaser: "Final mission: turn everything you've learned into a real, sellable AI service.",
          tools: ["Zapier (free tier)"],
          difficulty: "Builder",
          duration: "~12 min",
          premium: true
        },
        {
          id: "ai-5",
          title: "Package an AI Skill Into a Paid Service",
          mission: "Define 3 small AI-powered services you could sell to someone this week.",
          description: "Earn from what you just learned.",
          intro: "People already pay for AI-assisted work \u2014 content drafts, image generation, CV polishing. You don't need to be an expert, just useful to one specific person with one specific problem.",
          whyItMatters: "You now know how to prompt well, save time and automate tasks \u2014 this mission turns those exact skills into something you could genuinely get paid for.",
          outcome: "A list of 3 sellable AI services with who'd pay for each.",
          videoUrl: yt("htZRCE2GgIs"),
          challenge: "List 3 small AI services you could offer this week (e.g. CV polish, blog drafts, image edits).",
          builderTip: "Offer your first service free to one real person to get a testimonial before charging anyone.",
          builderTips: [
            "Price your first few jobs low just to get real feedback and a portfolio example.",
            "Post your service idea in one WhatsApp group or community you're already part of."
          ],
          mistakes: [
            "Trying to offer every AI service at once instead of picking one to get good at.",
            "Never actually reaching out to a real potential customer."
          ],
          skills: ["Turning a skill into a service", "Basic freelancing thinking"],
          resources: [
            { label: "ChatGPT", url: "https://chatgpt.com/" }
          ],
          reflection: "Which of your 3 service ideas would you feel most confident offering to a stranger?",
          nextTeaser: "With one AI workflow built, you can now chain automations together or land your first real client.",
          tools: ["ChatGPT (free)"],
          difficulty: "Advanced",
          duration: "~12 min",
          premium: true
        }
      ]
    },
    {
      id: "ui-ux-design",
      title: "UI/UX Design",
      emoji: "\u{1F3A8}",
      tagline: "Design beautiful apps",
      description: "Learn to design screens and user flows using tools such as Figma.",
      searchKeywords: ["ui", "ux", "design", "figma", "interface", "user experience"],
      featured: true,
      projectArc: {
        projectName: "Your first design portfolio plan",
        promise: "By mission 5 you'll have designed a full landing page in Figma and mapped out the 3-project portfolio that gets you hired.",
        whatsNext: [
          "Build all 3 portfolio projects out fully in Figma",
          "Turn one Figma design into a real coded website",
          "Get feedback on your portfolio from a designer community online"
        ]
      },
      lessons: [
        {
          id: "ux-1",
          title: "Spot Good UX vs Bad UX",
          mission: "Audit 3 apps on your phone for one great UX moment and one frustrating one.",
          description: "The difference everyone confuses.",
          intro: "UI is how it looks. UX is how it works. A pretty app nobody can use has good UI and bad UX. The best products nail both \u2014 and you can train your eye to spot the difference today.",
          whyItMatters: "Every design decision you make in the next four missions depends on being able to tell good UX from bad. This mission trains that eye before you start designing anything yourself.",
          outcome: "A written mini-audit of 3 apps you use daily.",
          videoUrl: yt("SRec90j6lTY"),
          challenge: "Open 3 apps on your phone. For each, write 1 thing that's great UX and 1 that's frustrating.",
          builderTip: "Screenshot the moments you flag \u2014 you'll want them later for a portfolio case study.",
          builderTips: [
            "Notice moments where you hesitate or tap the wrong thing \u2014 that's usually bad UX.",
            "Compare a well-funded app to a smaller one to see the difference budget can make."
          ],
          mistakes: [
            "Confusing 'looks nice' with 'works well' \u2014 they're not the same thing.",
            "Only noticing the bad moments and ignoring what's actually working well."
          ],
          skills: ["UX evaluation", "Critical observation"],
          resources: [
            { label: "Nielsen Norman Group: UX basics", url: "https://www.nngroup.com/articles/definition-user-experience/" }
          ],
          reflection: "Which app frustrated you the most, and what would you change about it?",
          nextTeaser: "Next you'll open Figma for the first time and place your very first shapes.",
          tools: ["Your phone"],
          difficulty: "Starter",
          duration: "~12 min"
        },
        {
          id: "ux-2",
          title: "Draw Your First Frame in Figma",
          mission: "Create a Figma account and place your first shapes inside a frame.",
          description: "The tool you'll actually use.",
          intro: "Figma is the design tool the whole industry uses \u2014 free, browser-based, and the only tool you need to know for years. This mission gets your hands moving inside it immediately.",
          whyItMatters: "You now know what good and bad UX feels like \u2014 this mission gives you the actual tool to start designing your own screens, starting simple with shapes and a frame.",
          outcome: "A Figma frame containing 3 shapes you placed yourself.",
          videoUrl: yt("jQ1sfKIl50E"),
          challenge: "Sign up for Figma (free). Create one frame and drag in 3 shapes \u2014 that's it.",
          builderTip: "Press 'F' for frame and 'R' for rectangle \u2014 Figma's keyboard shortcuts save huge amounts of time.",
          builderTips: [
            "Rename your frame and layers as you go \u2014 it keeps bigger projects manageable later.",
            "Try changing shape colours and corner radius just to get a feel for the panel."
          ],
          mistakes: [
            "Placing shapes outside the frame boundary by accident.",
            "Not renaming layers, making it hard to find things as your file grows."
          ],
          skills: ["Figma basics", "Frames and shapes"],
          resources: [
            { label: "Figma", url: "https://www.figma.com/" },
            { label: "Figma basics tutorial", url: "https://help.figma.com/hc/en-us/categories/360002051613-Getting-started" }
          ],
          reflection: "What Figma shortcut do you think you'll use the most going forward?",
          nextTeaser: "Next you'll go further and recreate a real screen from an app you actually love.",
          tools: ["Figma (free)"],
          difficulty: "Starter",
          duration: "~13 min"
        },
        {
          id: "ux-3",
          title: "Recreate a Real App Screen",
          mission: "Rebuild one screen from an app you love, using frames and components.",
          description: "Go deeper at your own pace.",
          intro: "This build-along covers frames, components, auto-layout and prototyping \u2014 Figma's four superpowers. Watch in chunks and recreate as you go instead of all at once.",
          whyItMatters: "Placing basic shapes was just a warm-up \u2014 this mission has you rebuild a real, polished screen, which is exactly the skill you'll need to design your own landing page next.",
          outcome: "A recreated version of a real app screen, built by you in Figma.",
          videoUrl: yt("nZ57MPVbHUg"),
          challenge: "Recreate one screen from any app you love (Instagram login, M-Pesa home, etc.) in Figma.",
          builderTip: "Zoom into the real app screenshot and match spacing pixel-by-pixel \u2014 that habit builds a sharp eye fast.",
          builderTips: [
            "Use auto-layout so your design doesn't fall apart if you tweak content later.",
            "Turn repeated elements (like buttons) into components so you can reuse them."
          ],
          mistakes: [
            "Eyeballing spacing instead of actually measuring the original screenshot.",
            "Rebuilding everything from scratch instead of reusing components you already made."
          ],
          skills: ["Components", "Auto-layout", "Attention to detail"],
          resources: [
            { label: "Figma: auto-layout", url: "https://help.figma.com/hc/en-us/articles/360040451373-Explore-auto-layout-properties" },
            { label: "Figma: components", url: "https://help.figma.com/hc/en-us/articles/360038662654-Guide-to-components-in-Figma" }
          ],
          reflection: "How close did your recreation get to the real app, and where did it differ?",
          nextTeaser: "Next you'll apply everything so far to design a full landing page from scratch.",
          tools: ["Figma (free)"],
          difficulty: "Builder",
          duration: "~15 min"
        },
        {
          id: "ux-4",
          title: "Design a Full Landing Page",
          mission: "Design a complete one-page website in Figma for a real or fictional business.",
          description: "Apply everything to one project.",
          intro: "Designing a full landing page forces you to use everything: grids, typography, colour, hierarchy. The goal isn't perfection \u2014 it's making 100 small decisions and learning from each.",
          whyItMatters: "You've practiced on a small recreated screen \u2014 now you'll design something complete and original, the exact kind of project that becomes the centerpiece of your portfolio next.",
          outcome: "A finished landing page design ready to show off.",
          videoUrl: yt("1ucLq6JTxac"),
          challenge: "Design a single-page website in Figma for a fake (or real) Kenyan business \u2014 a barber, kibanda, tutor.",
          builderTip: "Use Google Fonts pairings (like Poppins + Inter) instead of guessing font combinations.",
          builderTips: [
            "Sketch the layout on paper first so you're not designing and deciding structure at the same time.",
            "Keep a consistent spacing scale (like multiples of 8px) throughout the page."
          ],
          mistakes: [
            "Using too many fonts or colours, making the page feel unfocused.",
            "Skipping a clear call-to-action button, which every landing page needs."
          ],
          skills: ["Layout and hierarchy", "Typography pairing", "Full-page design"],
          resources: [
            { label: "Google Fonts", url: "https://fonts.google.com/" },
            { label: "Figma community (free templates)", url: "https://www.figma.com/community" }
          ],
          reflection: "If a real business owner saw this page, would they want it built for real?",
          nextTeaser: "Final mission: turn this and past work into a 3-project portfolio built to get you hired.",
          tools: ["Figma (free)"],
          difficulty: "Builder",
          duration: "~15 min",
          premium: true
        },
        {
          id: "ux-5",
          title: "Publish a Portfolio That Gets You Hired",
          mission: "Pick and outline the 3 projects that will make up your first design portfolio.",
          description: "Turn your work into income.",
          intro: "Designers get hired from portfolios, not certificates. 3 strong projects beat 10 weak ones. Show your thinking, not just the final screens.",
          whyItMatters: "You've built a recreated screen and a full landing page across the last two missions \u2014 this mission turns that real work into a portfolio plan that can actually get you hired.",
          outcome: "A defined 3-project portfolio plan ready to build out.",
          videoUrl: yt("mmgxspm9JWs"),
          challenge: "List the 3 design projects you'll put in your first portfolio (real or self-initiated).",
          builderTip: "Use Figma's free 'Share' link as your live portfolio \u2014 no separate website needed to start.",
          builderTips: [
            "For each project, write one sentence about the problem it solved, not just what it looks like.",
            "Include your landing page from the last mission as one of your 3 projects."
          ],
          mistakes: [
            "Including too many small, unfinished projects instead of 3 strong ones.",
            "Showing only final screens with no explanation of your design decisions."
          ],
          skills: ["Portfolio building", "Explaining design decisions"],
          resources: [
            { label: "Figma: sharing your file", url: "https://help.figma.com/hc/en-us/articles/360040531773-Share-files-and-prototypes" }
          ],
          reflection: "Which of your 3 chosen projects are you proudest to show someone right now?",
          nextTeaser: "With your portfolio plan set, you can now build all 3 projects out fully and start sharing them for feedback.",
          tools: ["Figma (free)"],
          difficulty: "Advanced",
          duration: "~17 min",
          premium: true
        }
      ]
    },
    {
      id: "cybersecurity",
      title: "Cybersecurity",
      emoji: "\u{1F510}",
      tagline: "Learn ethical hacking",
      description: "Learn how security weaknesses arise and how to protect systems you are authorised to test.",
      searchKeywords: ["security", "hacking", "cyber", "ethical", "hacker", "protect"],
      featured: true,
      projectArc: {
        projectName: "Your personal security lockdown",
        promise: "By mission 5 you'll have checked, upgraded and locked down your own real accounts \u2014 and mapped a real path into the cybersecurity field.",
        whatsNext: [
          "Learn basic networking to understand how attacks actually travel",
          "Try a beginner-friendly ethical hacking platform like TryHackMe",
          "Start working toward the Google Cybersecurity Certificate"
        ]
      },
      lessons: [
        {
          id: "cyber-1",
          title: "Check If You've Already Been Hacked",
          mission: "Check your own email for past data breaches and fix any exposed passwords.",
          description: "The field in 7 minutes.",
          intro: "Cybersecurity is the job of keeping data, money and identities safe from theft. Every bank, hospital and school in Kenya now hires for this. It's not just hacking \u2014 it's defence.",
          whyItMatters: "Before learning to defend anything else, you need to know if your own accounts are already exposed. This mission is the starting checkpoint for the security lockdown you'll build over the next four missions.",
          outcome: "Confirmation your accounts are checked, with any exposed passwords changed.",
          videoUrl: yt("inWWhr5tnEA"),
          challenge: "Check haveibeenpwned.com with your email. If it's been in a breach, change those passwords.",
          builderTip: "Use a free password manager like Bitwarden so you never reuse a password again.",
          builderTips: [
            "Check every email address you actually use, not just your main one.",
            "If a password shows up in a breach, change it everywhere else you reused it too."
          ],
          mistakes: [
            "Assuming you're safe just because you haven't heard about a breach in the news.",
            "Changing a breached password to something only slightly different."
          ],
          skills: ["Breach awareness", "Account hygiene"],
          resources: [
            { label: "Have I Been Pwned", url: "https://haveibeenpwned.com/" },
            { label: "Bitwarden (free password manager)", url: "https://bitwarden.com/" }
          ],
          reflection: "Were any of your accounts flagged, and how did that make you feel about your own security?",
          nextTeaser: "Next you'll fix your weakest password properly using a technique attackers can't easily crack.",
          tools: ["haveibeenpwned.com"],
          difficulty: "Starter",
          duration: "~10 min"
        },
        {
          id: "cyber-2",
          title: "Upgrade Your Weakest Password",
          mission: "Replace your weakest real password with a strong 4-word passphrase.",
          description: "The math behind weak vs strong.",
          intro: "Modern computers guess billions of passwords per second \u2014 'Password123' lasts 0.1 seconds. A long passphrase of 4 random words can outlast your lifetime. One habit blocks most attacks.",
          whyItMatters: "You just checked whether your accounts were exposed \u2014 this mission fixes the root cause by replacing weak passwords with ones that are actually hard to crack.",
          outcome: "One real account upgraded to a strong, memorable passphrase.",
          videoUrl: yt("3NjQ9b3pgIg"),
          challenge: "Replace your weakest password with a 4-word passphrase like 'mango-river-bicycle-cloud'.",
          builderTip: "Pick 4 totally unrelated words \u2014 related words are easier for cracking tools to guess.",
          builderTips: [
            "Add a number or symbol somewhere in the passphrase for extra strength.",
            "Store the new passphrase in a password manager instead of trying to memorise every account's."
          ],
          mistakes: [
            "Using words that are personally guessable, like your name or birth year.",
            "Reusing the same new passphrase across multiple accounts."
          ],
          skills: ["Password strength theory", "Building strong passphrases"],
          resources: [
            { label: "Bitwarden password strength testing", url: "https://bitwarden.com/password-strength/" }
          ],
          reflection: "How much longer do you think your new passphrase would take to crack?",
          nextTeaser: "Next you'll watch a real password get cracked live and lock your accounts down with 2FA.",
          tools: ["Password manager (optional)"],
          difficulty: "Starter",
          duration: "~12 min"
        },
        {
          id: "cyber-3",
          title: "Turn On Real Two-Factor Protection",
          mission: "Watch a password get cracked live, then lock down your accounts with 2FA.",
          description: "The attack you're defending against.",
          intro: "Seeing real password cracking \u2014 billions of guesses per second on a GPU \u2014 makes security click for life. It's also why hashing, salting and 2FA exist in the first place.",
          whyItMatters: "Even a strong password can eventually fail \u2014 2FA is the second lock on the door. This mission adds that layer to the accounts you already strengthened.",
          outcome: "2FA switched on for at least one of your real accounts.",
          videoUrl: yt("K-96JmC2AkE"),
          challenge: "Turn on 2-factor authentication for your Gmail / WhatsApp / M-Pesa. Today.",
          builderTip: "Use an authenticator app (Google Authenticator, free) instead of SMS 2FA where possible \u2014 it's harder to intercept.",
          builderTips: [
            "Save your backup codes somewhere safe in case you lose your phone.",
            "Turn on 2FA for your email first \u2014 it's the account that can reset everything else."
          ],
          mistakes: [
            "Losing access to 2FA codes with no backup method saved.",
            "Only enabling 2FA on one account and skipping your most important ones."
          ],
          skills: ["Two-factor authentication", "Understanding attack methods"],
          resources: [
            { label: "Google Authenticator", url: "https://support.google.com/accounts/answer/1066447" }
          ],
          reflection: "Which account did you protect with 2FA first, and why did you choose it?",
          nextTeaser: "Next you'll learn to spot the phishing scams that try to bypass all of this.",
          tools: ["Google Authenticator (free)"],
          difficulty: "Builder",
          duration: "~15 min"
        },
        {
          id: "cyber-4",
          title: "Catch a Phishing Attack Before It Catches You",
          mission: "Find a real suspicious message on your phone and identify 3 red flags in it.",
          description: "Spot the trap before you click.",
          intro: "Most real breaches don't need fancy hacking \u2014 they use phishing: fake emails, fake M-Pesa SMS, fake job offers. Seeing how easy these are to fake is the best defence against falling for one.",
          whyItMatters: "Strong passwords and 2FA won't help if you hand over your details willingly. This mission trains you to spot the scams designed to trick you into doing exactly that.",
          outcome: "A real message you've reviewed and correctly flagged as safe or a scam.",
          videoUrl: yt("u9dBGWVwMMA"),
          challenge: "Find one suspicious SMS or email in your phone. Spot 3 red flags (urgency, weird link, bad grammar).",
          builderTip: "Hover over links before clicking (or long-press on mobile) to preview the real destination URL.",
          builderTips: [
            "Check the sender's actual email address, not just the display name.",
            "Be extra suspicious of any message that pressures you to act immediately."
          ],
          mistakes: [
            "Trusting a message just because it uses a familiar logo or brand name.",
            "Clicking a link to 'check if it's safe' instead of inspecting it first."
          ],
          skills: ["Phishing detection", "Spotting social engineering"],
          resources: [
            { label: "Google: how to recognize phishing", url: "https://support.google.com/mail/answer/8253" }
          ],
          reflection: "What was the biggest giveaway in the suspicious message you found?",
          nextTeaser: "Final mission: turn everything you've locked down into a real path toward a cybersecurity career.",
          tools: ["Your phone or email inbox"],
          difficulty: "Builder",
          duration: "~15 min",
          premium: true
        },
        {
          id: "cyber-5",
          title: "Map Your Path Into Cybersecurity",
          mission: "Research a real cybersecurity certificate and note the skills it would teach you.",
          description: "A real path into the field.",
          intro: "Cybersecurity has more open jobs than people to fill them, globally and in Kenya. The Google Cybersecurity Certificate is a real, recognised entry point worth understanding before you commit.",
          whyItMatters: "You've spent four missions locking down your own accounts \u2014 this final mission turns that hands-on experience into a real plan for a career defending others.",
          outcome: "A clear 3-skill roadmap toward your first cybersecurity credential.",
          videoUrl: yt("jw_Kp2mP2nw"),
          challenge: "Browse the Google Cybersecurity Certificate on Coursera. Note 3 skills you'd need to learn.",
          builderTip: "Coursera offers financial aid on certificates \u2014 apply if the fee is a barrier.",
          builderTips: [
            "Check if your skills from earlier missions (2FA, phishing detection) already overlap with the syllabus.",
            "Look up one real job posting in cybersecurity to see what skills employers actually ask for."
          ],
          mistakes: [
            "Assuming you need a fancy degree before you can start learning cybersecurity skills.",
            "Picking a certificate without checking if it's recognised by real employers."
          ],
          skills: ["Career planning", "Researching credentials"],
          resources: [
            { label: "Google Cybersecurity Certificate", url: "https://www.coursera.org/professional-certificates/google-cybersecurity" }
          ],
          reflection: "Which of the 3 skills you noted feels the most exciting to actually learn next?",
          nextTeaser: "With your own accounts secured, you're ready to try a beginner ethical hacking platform like TryHackMe.",
          tools: ["Coursera (free to browse)"],
          difficulty: "Advanced",
          duration: "~15 min",
          premium: true
        }
      ]
    }
  ]
};

// src/data/curriculum/business.ts
var business = {
  id: "business",
  title: "Business",
  emoji: "\u{1F680}",
  description: "Explore freelancing, marketing, running a business and managing money.",
  icon: "Briefcase",
  color: "hsl(var(--accent-emerald))",
  branches: [
    {
      id: "freelancing",
      title: "Freelancing",
      emoji: "\u{1F91D}",
      tagline: "Get paid for skills you have",
      description: "Choose a service, practise pitching it and learn how to find potential clients in Kenya and online.",
      searchKeywords: ["freelance", "client", "money", "income", "fiverr", "upwork", "earn"],
      featured: true,
      projectArc: {
        projectName: "Your first paid freelance gig",
        promise: "By the end of this branch you'll have picked a sellable skill, built a real Fiverr gig around it, and sent it out to real clients.",
        whatsNext: [
          "Deliver your first order and ask for a 5-star review",
          "Raise your price once you have 3 reviews",
          "Add a second gig to double your chances of landing work"
        ]
      },
      lessons: [
        {
          id: "freelance-1",
          title: "Find Your First Sellable Skill",
          mission: "List and rank the skills you already have that someone would pay for.",
          description: "Spot the skill you can sell now.",
          intro: "Freelancers provide services to clients rather than working as employees. In Kenya, examples include writing, design, video editing and coding. Choose something you can deliver reliably, and be clear about what you can do.",
          whyItMatters: "This is the starting point of the whole branch \u2014 every gig, pitch and payment you build later depends on picking the right skill first. Get this right and everything after it gets easier.",
          outcome: "A ranked list of 3 skills you could sell this month.",
          videoUrl: yt("70rca3DMboY"),
          challenge: "List 3 skills you have, even basic ones (typing, English, design, social media). Rank them by how confident you feel.",
          builderTip: "Open a free Google Doc titled 'Skills Inventory' \u2014 you'll keep adding to it as you learn.",
          builderTips: [
            "Ask a friend what they'd pay you to help with \u2014 outside opinions reveal skills you overlook.",
            "Don't rank by passion, rank by 'could I do this for a stranger today?'"
          ],
          mistakes: [
            "Waiting until you feel like an 'expert' before listing anything.",
            "Only listing skills you enjoy, ignoring skills people actually pay for."
          ],
          skills: ["Self-assessment", "Market awareness"],
          resources: [
            { label: "Fiverr categories (see what sells)", url: "https://www.fiverr.com/categories" },
            { label: "Upwork skill marketplace", url: "https://www.upwork.com/nx/find-work/" }
          ],
          reflection: "Which of your 3 skills surprised you the most once you wrote it down?",
          nextTeaser: "Next, you'll narrow this list down to the ONE skill you'll actually try to sell first.",
          tools: ["Google Docs"],
          difficulty: "Starter",
          duration: "~10 min"
        },
        {
          id: "freelance-2",
          title: "Choose Your One Starter Skill",
          mission: "Commit to one skill and write your reason for picking it.",
          description: "Choose what to sell first.",
          intro: "Choose a service you can deliver to a reasonable standard. Look for real customer needs in areas such as writing, simple design, video editing or data entry.",
          whyItMatters: "You listed 3 skills last mission \u2014 now you need one to actually build a business around. Committing here stops you from spreading thin across gigs that never get finished.",
          outcome: "One chosen starter skill with a written justification.",
          videoUrl: yt("153Q52YQdFg"),
          challenge: "Pick ONE skill from your list. Write 3 sentences about why you'd hire yourself for it.",
          builderTip: "Search for similar services on Fiverr. Listings show what sellers offer; reviews and recent orders, where visible, provide better clues about demand.",
          builderTips: [
            "If two skills seem equally promising, compare demand, competition, and the time you need to learn each one. More listings alone do not prove demand.",
            "Say the skill out loud as 'I help people with ___' \u2014 if it sounds awkward, it's the wrong pick."
          ],
          mistakes: [
            "Choosing the 'coolest' skill instead of the one with buyers already searching for it.",
            "Picking a skill you have zero proof or sample work for."
          ],
          skills: ["Decision-making", "Niche selection"],
          resources: [
            { label: "Fiverr seller search", url: "https://www.fiverr.com/" },
            { label: "Upwork categories", url: "https://www.upwork.com/nx/find-work/" }
          ],
          reflection: "What made you finally choose this skill over the other two?",
          nextTeaser: "Next, you'll turn this chosen skill into a real, live profile buyers can find.",
          tools: ["Google Docs"],
          difficulty: "Starter",
          duration: "~10 min"
        },
        {
          id: "freelance-3",
          title: "Create Your Fiverr Profile",
          mission: "Set up a free Fiverr account and scope out 10 competing gigs.",
          description: "Create your first gig or profile.",
          intro: "Fiverr and Upwork both pay in ways that reach M-Pesa. Fiverr is faster to start since you set what you offer. Before publishing, study how sellers in your skill present themselves.",
          whyItMatters: "With your skill chosen, this is where it becomes a real, searchable listing. Studying 10 competitors now means your gig won't look amateur when you write it next mission.",
          outcome: "A live Fiverr account with notes on 10 competitor gigs.",
          videoUrl: yt("mVdyKy2Hn0U"),
          challenge: "Create a free account on Fiverr. Don't publish yet \u2014 explore 10 gigs in your skill and note their pricing.",
          builderTip: "Screenshot the 3 gigs you like most into one folder \u2014 you'll steal their structure next mission.",
          builderTips: [
            "Use a real profile photo, not a logo \u2014 buyers trust faces more on new accounts.",
            "Note the price range of the top 10 gigs so you don't undersell yourself later."
          ],
          mistakes: [
            "Publishing a gig before researching what top sellers actually offer.",
            "Copying a competitor's exact wording instead of just their structure."
          ],
          skills: ["Competitive research", "Platform setup"],
          resources: [
            { label: "Fiverr seller sign up", url: "https://www.fiverr.com/start_selling" },
            { label: "Upwork sign up", url: "https://www.upwork.com/nx/signup/" }
          ],
          reflection: "What's one thing the top-rated gigs all had in common?",
          nextTeaser: "Next, you'll use what you learned to write your own gig that's built to convert.",
          tools: ["Fiverr"],
          difficulty: "Builder",
          duration: "~12 min"
        },
        {
          id: "freelance-4",
          title: "Write a Gig That Sells",
          mission: "Draft a scroll-stopping gig title and description for your skill.",
          description: "What makes clients click 'order'.",
          intro: "Clients scan, they don't read. Your title, image, and first sentence do 90% of the work. Copy the FORMAT of top-rated gigs in your category \u2014 never copy their words.",
          whyItMatters: "Your account and research from last mission are useless without a gig clients actually want to click. This draft becomes the exact thing you publish in the final mission.",
          outcome: "A drafted gig title, image plan, and 3-line description.",
          videoUrl: yt("rLfAImFUwds"),
          challenge: "Write a draft gig title and 3-line description for your skill using the format you saved earlier.",
          builderTip: "Use Canva's free templates to mock up a simple gig cover image in under 5 minutes.",
          builderTips: [
            "Lead your title with the result the client gets, not just the task you do.",
            "Read your draft out loud \u2014 if it's confusing to say, it's confusing to read too."
          ],
          mistakes: [
            "Writing a vague title like 'I will do design' instead of a specific outcome.",
            "Skipping the gig image \u2014 listings without one get far fewer clicks."
          ],
          skills: ["Copywriting", "Basic visual design"],
          resources: [
            { label: "Canva (free design tool)", url: "https://www.canva.com/" },
            { label: "Fiverr seller guide", url: "https://www.fiverr.com/resources/guides" }
          ],
          reflection: "Would YOU click your own gig title if you saw it as a stranger?",
          nextTeaser: "Next, you'll publish this gig or pitch it directly to land your very first paying client.",
          tools: ["Fiverr", "Canva"],
          difficulty: "Builder",
          duration: "~12 min",
          premium: true
        },
        {
          id: "freelance-5",
          title: "Publish and Pitch for Your First Client",
          mission: "Publish your gig or send 5 personalised proposals to land a paying job.",
          description: "Land that first paying job.",
          intro: "The first client is the hardest. Most beginners win it by pricing low, replying fast, and over-delivering on one small job. One 5-star review makes the next job much easier.",
          whyItMatters: "This is the payoff of the whole branch \u2014 the gig you drafted last mission finally goes live and gets in front of real buyers who can pay you.",
          outcome: "A published gig or 5 sent proposals, tracked in a sheet.",
          videoUrl: yt("AomSFPbUMHQ"),
          challenge: "Publish your gig OR send 5 personalised proposals on Upwork this week. Log each one in a spreadsheet.",
          builderTip: "Keep a simple Google Sheet: client name, date pitched, follow-up date. Follow up after 3 days.",
          builderTips: [
            "Personalise the first line of every proposal \u2014 mention their actual project by name.",
            "Reply to messages within an hour if you can \u2014 speed wins beginner clients."
          ],
          mistakes: [
            "Sending the same copy-pasted proposal to every client.",
            "Giving up after zero replies to the first 2-3 pitches."
          ],
          skills: ["Sales outreach", "Client communication", "Follow-up systems"],
          resources: [
            { label: "Upwork proposal tips", url: "https://www.upwork.com/resources/how-to-write-a-proposal" },
            { label: "Google Sheets", url: "https://www.google.com/sheets/about/" }
          ],
          reflection: "What was the hardest part of putting yourself out there for a client?",
          nextTeaser: "You've landed your shot at a first client \u2014 next, focus on delivering great work to earn a 5-star review and repeat business.",
          tools: ["Fiverr", "Upwork", "Google Sheets"],
          difficulty: "Advanced",
          duration: "~15 min",
          premium: true
        }
      ]
    },
    {
      id: "content-creation",
      title: "Content Creation",
      emoji: "\u{1F3A5}",
      tagline: "Build an audience online",
      description: "Plan, make and review videos or posts for a particular audience.",
      searchKeywords: ["content", "youtube", "tiktok", "instagram", "creator", "audience", "social"],
      featured: true,
      projectArc: {
        projectName: "Your first published, hook-driven video",
        promise: "By the end of this branch you'll have a niche, a filmed and edited clip, and a real posting schedule live on your account.",
        whatsNext: [
          "Post consistently for 30 days and track which hooks perform best",
          "Reach out to a small brand for your first paid collaboration",
          "Repurpose your best clip across TikTok, Instagram, and YouTube Shorts"
        ]
      },
      lessons: [
        {
          id: "content-1",
          title: "Scout the Opportunity",
          mission: "Find 2 small creators proving the niche you're curious about already works.",
          description: "Understand the real opportunity.",
          intro: "Content creation isn't just for famous people. Small accounts under 10k followers earn from brand deals, affiliate links, services, and digital products. Consistency on one platform beats spreading thin.",
          whyItMatters: "Before you post anything, you need proof your idea can actually work. Finding creators who already prove it lowers the risk of wasting weeks on a dead niche.",
          outcome: "A shortlist of 2 small creators worth studying weekly.",
          videoUrl: yt("gXfLl3qYy0k"),
          challenge: "Name 2 small creators (under 50k followers) you'd happily watch every week. Note what they post about.",
          builderTip: "Save their content into a TikTok/Instagram 'inspiration' collection so it's easy to revisit.",
          builderTips: [
            "Look at their comments, not just their views \u2014 real engagement is a better signal.",
            "Note how often they post \u2014 consistency matters more than production quality."
          ],
          mistakes: [
            "Only studying huge, famous creators whose growth path doesn't apply to you.",
            "Picking creators outside your interests just because they're popular."
          ],
          skills: ["Market research", "Trend spotting"],
          resources: [
            { label: "TikTok Creator Portal", url: "https://www.tiktok.com/creators/creator-portal/" },
            { label: "Instagram Creators hub", url: "https://creators.instagram.com/" }
          ],
          reflection: "What do your 2 chosen creators have in common that makes them work?",
          nextTeaser: "Next, you'll use what you learned here to lock in your own specific niche.",
          tools: ["TikTok or Instagram"],
          difficulty: "Starter",
          duration: "~10 min"
        },
        {
          id: "content-2",
          title: "Pick Your Niche",
          mission: "Narrow your topic down to one specific niche you could post about daily.",
          description: "Find the topic only you can own.",
          intro: "Niches grow faster than general accounts. 'Cooking Kenyan student meals' beats 'cooking'. Pick a topic you can post about for 30 days without getting bored.",
          whyItMatters: "The creators you scouted last mission all won by owning a specific lane \u2014 now it's your turn to define yours before you ever pick up your phone to film.",
          outcome: "One chosen niche, circled and written down.",
          videoUrl: yt("TLCuJRivmhU"),
          challenge: "Write down 3 niche ideas. Circle the one you'd post about every day for free.",
          builderTip: "Test the niche name in TikTok search \u2014 if related videos already get views, the niche is alive.",
          builderTips: [
            "Make your niche specific enough to describe in one sentence to a stranger.",
            "Pick something you can talk about even on a boring, low-energy day."
          ],
          mistakes: [
            "Choosing a niche that's too broad to stand out in search or the feed.",
            "Picking a niche based on trends instead of something you can sustain."
          ],
          skills: ["Positioning", "Niche validation"],
          resources: [
            { label: "TikTok search", url: "https://www.tiktok.com/search" },
            { label: "Google Trends", url: "https://trends.google.com/trends/" }
          ],
          reflection: "Could you honestly post about this niche every day for 30 days?",
          nextTeaser: "Next, you'll stop planning and film your very first clip in this niche.",
          tools: ["TikTok or Instagram"],
          difficulty: "Starter",
          duration: "~10 min"
        },
        {
          id: "content-3",
          title: "Film Your First Clip",
          mission: "Shoot one clean 30-second video on your phone about your niche.",
          description: "Shoot good video with what you have.",
          intro: "Every modern phone shoots great video. What matters: natural light (face a window), steady framing (lean on something), and clear audio (record close to your mouth or use earphones).",
          whyItMatters: "Your niche from last mission is just an idea until it exists on camera. This raw clip is the first real asset of your content brand.",
          outcome: "One raw 30-second video clip saved to your phone.",
          videoUrl: yt("vfgXdSaaSPQ"),
          challenge: "Record one 30-second clip of yourself talking about your niche. Just one \u2014 don't aim for perfect.",
          builderTip: "Use CapCut (free) to trim the start/end and add captions in under 5 minutes.",
          builderTips: [
            "Film 2-3 takes so you have options to choose from when editing.",
            "Prop your phone against something steady instead of holding it \u2014 shaky video loses viewers fast."
          ],
          mistakes: [
            "Re-filming endlessly chasing 'perfect' instead of finishing one usable take.",
            "Recording with background noise that drowns out your voice."
          ],
          skills: ["Filming basics", "Lighting and framing"],
          resources: [
            { label: "CapCut (free editor)", url: "https://www.capcut.com/" },
            { label: "TikTok filming tips", url: "https://www.tiktok.com/creators/creator-portal/" }
          ],
          reflection: "What felt hardest about filming yourself \u2014 and how could you fix it next time?",
          nextTeaser: "Next, you'll write hooks that make sure this footage actually gets watched.",
          tools: ["Phone camera", "CapCut"],
          difficulty: "Builder",
          duration: "~12 min"
        },
        {
          id: "content-4",
          title: "Write 5 Scroll-Stopping Hooks",
          mission: "Write 5 different opening lines for the same video idea.",
          description: "The most important 3 seconds.",
          intro: "The first 3 seconds decide everything. Strong hooks: ask a question, state a bold claim, show the end result first, or break a pattern. No hook means no views, no matter how good the rest is.",
          whyItMatters: "The clip you filmed last mission won't get watched without a strong opening line \u2014 this is what turns your raw footage into something worth publishing.",
          outcome: "5 written hook options ready to test.",
          videoUrl: yt("LmXpbP7dD48"),
          challenge: "Write 5 different hook lines for the same video idea. Pick your favorite and say it on camera.",
          builderTip: "Use ChatGPT (free) to generate 10 more hook variations, then pick the punchiest ones yourself.",
          builderTips: [
            "Say each hook out loud \u2014 the one that grabs YOUR attention is usually the strongest.",
            "Steal hook structures (not words) from viral videos in your niche."
          ],
          mistakes: [
            "Starting the video with 'Hi guys, welcome back' instead of the hook.",
            "Writing hooks that are clever but don't relate to the actual video content."
          ],
          skills: ["Copywriting", "Attention-grabbing storytelling"],
          resources: [
            { label: "ChatGPT (free)", url: "https://chat.openai.com/" },
            { label: "TikTok Creator Portal", url: "https://www.tiktok.com/creators/creator-portal/" }
          ],
          reflection: "Which of your 5 hooks would make YOU stop scrolling, and why?",
          nextTeaser: "Next, you'll put a hook to work by publishing on a real, repeatable schedule.",
          tools: ["CapCut", "ChatGPT"],
          difficulty: "Builder",
          duration: "~12 min",
          premium: true
        },
        {
          id: "content-5",
          title: "Publish on a Real Schedule",
          mission: "Set a posting schedule and publish your first edited video live.",
          description: "How creators actually grow.",
          intro: "The algorithm rewards rhythm. 3 posts a week for 3 months beats 30 posts in one week. Pick a schedule you can actually hold \u2014 even 2 posts a week \u2014 and protect it.",
          whyItMatters: "Everything so far \u2014 niche, footage, hook \u2014 has been building toward this moment: your first video going live, backed by a schedule that keeps the momentum going.",
          outcome: "One published video and a written posting schedule.",
          videoUrl: yt("VdBY8Tv-s2Q"),
          challenge: "Decide a posting schedule, write it where you'll see it daily, and publish your first video today.",
          builderTip: "Set a recurring phone reminder for your posting days so consistency isn't left to willpower.",
          builderTips: [
            "Batch-film 2-3 videos in one sitting so you always have a backlog ready to post.",
            "Track views and watch-time weekly \u2014 that data tells you what to make next."
          ],
          mistakes: [
            "Posting inconsistently for a week then quitting after low views.",
            "Judging your first video's performance instead of judging your first 10."
          ],
          skills: ["Consistency systems", "Basic analytics reading"],
          resources: [
            { label: "TikTok analytics guide", url: "https://www.tiktok.com/creators/creator-portal/" },
            { label: "Instagram Insights guide", url: "https://help.instagram.com/1533933820244654" }
          ],
          reflection: "What schedule can you realistically keep for the next 30 days, no excuses?",
          nextTeaser: "With a published video and schedule live, you're ready to grow toward your first brand deal or collaboration.",
          tools: ["TikTok or Instagram", "CapCut"],
          difficulty: "Advanced",
          duration: "~15 min",
          premium: true
        }
      ]
    },
    {
      id: "entrepreneurship",
      title: "Entrepreneurship",
      emoji: "\u{1F680}",
      tagline: "Start your first business",
      description: "Test a small business idea before spending money on it.",
      searchKeywords: ["business", "startup", "founder", "entrepreneur", "company"],
      featured: true,
      projectArc: {
        projectName: "Your first validated, registered business idea",
        promise: "By the end of this branch you'll have a clear 'why', a real problem to solve, a testable MVP, real customer feedback, and an officially reserved business name.",
        whatsNext: [
          "Get your first paying customer using the pitch reactions you collected",
          "Fully register your business and open a business bank account",
          "Build a simple one-page website to make your business look official"
        ]
      },
      lessons: [
        {
          id: "entre-1",
          title: "Write Your Business's Why",
          mission: "Write one sentence explaining why your future business would exist.",
          description: "The foundation under every great business.",
          intro: "Every successful business answers one question clearly: WHY does this exist? People don't buy what you do, they buy why you do it \u2014 an idea from Simon Sinek that has shaped a generation of founders.",
          whyItMatters: "This 'why' becomes the filter for every decision in this branch \u2014 which problem you chase, which MVP you build, and who you'll pitch it to.",
          outcome: "One written 'why' sentence for your business idea.",
          videoUrl: yt("u4ZoJKF_VuA"),
          challenge: "Write ONE sentence: 'My business exists because\u2026'. Don't overthink it \u2014 just write it.",
          builderTip: "Pin that sentence to your phone lock screen for the week \u2014 it'll sharpen as you keep testing it.",
          builderTips: [
            "Write 3 rough versions before picking your final one \u2014 the first draft is rarely the best.",
            "Read your 'why' to a friend and see if it actually makes sense out loud."
          ],
          mistakes: [
            "Writing a 'why' about making money instead of solving a problem.",
            "Making the sentence too vague to guide any real decision later."
          ],
          skills: ["Vision-setting", "Clear writing"],
          resources: [
            { label: "Simon Sinek \u2014 Start With Why (talk)", url: "https://www.ted.com/talks/simon_sinek_how_great_leaders_inspire_action" },
            { label: "Notion (free notes)", url: "https://www.notion.so/" }
          ],
          reflection: "Does your 'why' sentence excite you, or does it sound like everyone else's?",
          nextTeaser: "Next, you'll go find the real problem your 'why' is actually meant to solve.",
          tools: ["Notes app"],
          difficulty: "Starter",
          duration: "~10 min"
        },
        {
          id: "entre-2",
          title: "Hunt for a Real Problem",
          mission: "List 5 real problems around you that could become a business idea.",
          description: "Ideas come from problems, not brainstorming.",
          intro: "Most beginner founders fail because they fall in love with an idea nobody wants. The best ideas come from real problems you or people around you already have. Michael Seibel of Y Combinator breaks down how to test that.",
          whyItMatters: "Your 'why' from last mission needs a real problem to attach to \u2014 without one, it's just a nice sentence with nothing to build on.",
          outcome: "A list of 5 real problems with one circled as your idea.",
          videoUrl: yt("vDXkpJw16os"),
          challenge: "List 5 problems you or your friends complain about every week. Circle one \u2014 that's your idea.",
          builderTip: "Ask 3 friends 'what's annoying about doing X?' \u2014 real quotes beat guessing every time.",
          builderTips: [
            "Circle problems people complain about repeatedly, not just once.",
            "Prefer problems you personally experience \u2014 you'll understand the fix better."
          ],
          mistakes: [
            "Choosing a problem that only you have ever noticed.",
            "Picking a problem too big to test with zero budget."
          ],
          skills: ["Problem discovery", "Customer empathy"],
          resources: [
            { label: "Y Combinator Startup School", url: "https://www.startupschool.org/" },
            { label: "Notion (free notes)", url: "https://www.notion.so/" }
          ],
          reflection: "Which of the 5 problems did the most people around you relate to?",
          nextTeaser: "Next, you'll shrink this problem down into the smallest thing you could build to test it.",
          tools: ["Notes app"],
          difficulty: "Starter",
          duration: "~10 min"
        },
        {
          id: "entre-3",
          title: "Describe Your MVP in One Line",
          mission: "Define the smallest possible version of your idea you could build this week.",
          description: "Launch ugly, learn fast.",
          intro: "An MVP \u2014 minimum viable product \u2014 is the tiniest version of your idea that proves people want it. It's meant to be ugly, simple and embarrassing. If you wait until it's perfect, you'll never launch.",
          whyItMatters: "The problem you circled last mission is still just a theory \u2014 an MVP turns it into something real people can actually try this week.",
          outcome: "One-sentence MVP description ready to build.",
          videoUrl: yt("QRZ_l7cVzzU"),
          challenge: "Describe your MVP in ONE sentence: 'It's a [thing] that lets [people] do [action].'",
          builderTip: "If it can be a WhatsApp message, a form, or a spreadsheet instead of an app \u2014 build that first.",
          builderTips: [
            "Cut every feature that isn't required to test the core problem.",
            "Set yourself a deadline of this week \u2014 MVPs die in endless planning."
          ],
          mistakes: [
            "Trying to build a polished app before testing if anyone wants it.",
            "Adding too many features instead of testing one core action."
          ],
          skills: ["Scoping", "Lean product thinking"],
          resources: [
            { label: "Y Combinator \u2014 How to Build an MVP", url: "https://www.startupschool.org/" },
            { label: "Google Forms (fast MVP tool)", url: "https://www.google.com/forms/about/" }
          ],
          reflection: "What's the ONE core action your MVP needs to prove people want?",
          nextTeaser: "Next, you'll take this MVP idea and pitch it to 3 real people to see how they react.",
          tools: ["Notes app"],
          difficulty: "Builder",
          duration: "~12 min"
        },
        {
          id: "entre-4",
          title: "Pitch 3 Real People Today",
          mission: "Message 3 real people your idea and record how they react.",
          description: "Do things that don't scale.",
          intro: "Your first 10 customers won't come from ads \u2014 they'll come from you DM-ing people, calling friends, posting in WhatsApp groups. Founders who can sell survive long enough to figure the rest out.",
          whyItMatters: "The MVP you defined last mission is worthless until real people react to it \u2014 this is the first honest signal of whether your idea actually works.",
          outcome: "3 logged pitches with real reactions written down.",
          videoUrl: yt("jycgK8EJ7B8"),
          challenge: "Message 3 people today and pitch your idea in 2 sentences. Note their reactions.",
          builderTip: "Ask 'would you pay for this?' directly \u2014 polite silence isn't the same as a real yes.",
          builderTips: [
            "Pitch people outside your close friend group too \u2014 they're less likely to just be nice.",
            "Write down their exact words, not your summary of what they meant."
          ],
          mistakes: [
            "Only pitching people who will automatically say yes to be supportive.",
            "Treating polite interest as a confirmed 'yes, I'd pay for that'."
          ],
          skills: ["Pitching", "Handling rejection", "Customer validation"],
          resources: [
            { label: "Y Combinator Startup School", url: "https://www.startupschool.org/" },
            { label: "WhatsApp Business", url: "https://www.whatsapp.com/business/" }
          ],
          reflection: "What reaction surprised you most, and what does it tell you about your idea?",
          nextTeaser: "With real reactions in hand, next you'll make the business official by reserving your name.",
          tools: ["WhatsApp"],
          difficulty: "Builder",
          duration: "~15 min",
          premium: true
        },
        {
          id: "entre-5",
          title: "Reserve Your Business Name",
          mission: "Search and reserve your business name on eCitizen to make it official.",
          description: "Make it official \u2014 Kenya edition.",
          intro: "Once your idea has even one paying customer, register it. In Kenya it costs under KSh 1,000 and takes about an hour on eCitizen. You get a real business name and the right to invoice.",
          whyItMatters: "The real reactions you collected last mission proved your idea has legs \u2014 reserving a name now turns it from 'an idea I tested' into a real, official business.",
          outcome: "A reserved business name on the eCitizen platform.",
          videoUrl: yt("4dbTC9J5sE4"),
          challenge: "Log into eCitizen and do a name search for your business \u2014 even just to reserve it.",
          builderTip: "Prepare 3 name options before searching \u2014 your first choice is often already taken.",
          builderTips: [
            "Keep the name short and easy to say out loud on a phone call.",
            "Avoid names too close to existing registered businesses to prevent rejection."
          ],
          mistakes: [
            "Registering before validating the idea has real demand.",
            "Picking a name that's hard to spell or search for online."
          ],
          skills: ["Business registration", "Official process navigation"],
          resources: [
            { label: "eCitizen portal", url: "https://www.ecitizen.go.ke/" },
            { label: "Business Registration Service (Kenya)", url: "https://brs.go.ke/" }
          ],
          reflection: "How did it feel to see your business name become official for the first time?",
          nextTeaser: "With a reserved name, you're ready to chase your first real paying customer and build your business bank account.",
          tools: ["eCitizen"],
          difficulty: "Advanced",
          duration: "~15 min",
          premium: true
        }
      ]
    },
    {
      id: "digital-marketing",
      title: "Digital Marketing",
      emoji: "\u{1F4C8}",
      tagline: "Get attention online",
      description: "Practise reaching customers through social media, search and email.",
      searchKeywords: ["marketing", "ads", "promotion", "sales", "growth", "seo"],
      featured: true,
      projectArc: {
        projectName: "Your first case-study marketing win",
        promise: "By the end of this branch you'll have chosen a channel, scouted competitors, started an email list, defined your ideal customer, and landed a free case-study client.",
        whatsNext: [
          "Turn your case study results into a portfolio page or PDF",
          "Pitch a small business a paid version of the same service",
          "Grow your email list into a weekly habit for a real business"
        ]
      },
      lessons: [
        {
          id: "mkt-1",
          title: "Pick Your One Marketing Channel",
          mission: "Choose the single marketing channel that fits your business best.",
          description: "The 30,000-foot view first.",
          intro: "Digital marketing is getting the right message to the right person at the right time, using the internet. Neil Patel's 10 essentials cover the whole landscape: SEO, email, paid ads, social \u2014 in one short sitting.",
          whyItMatters: "Every mission in this branch builds on the channel you choose here \u2014 pick it deliberately, since it shapes your research, your list-building, and your case study.",
          outcome: "One chosen marketing channel, written down with a reason.",
          videoUrl: yt("4abNIEHj-10"),
          challenge: "Pick ONE channel (SEO, email, TikTok, Instagram) that fits your business best. Just one.",
          builderTip: "Pick the channel where your ideal customer already spends time, not the one that's trendiest.",
          builderTips: [
            "Write down why you rejected the other channels \u2014 it clarifies your reasoning.",
            "Favor the channel you'd actually enjoy showing up to weekly."
          ],
          mistakes: [
            "Trying to do all channels at once instead of mastering one first.",
            "Picking a channel because it's trendy, not because your customer is there."
          ],
          skills: ["Strategic focus", "Channel evaluation"],
          resources: [
            { label: "Neil Patel \u2014 Digital Marketing basics", url: "https://neilpatel.com/what-is-digital-marketing/" },
            { label: "HubSpot Marketing Basics", url: "https://www.hubspot.com/marketing" }
          ],
          reflection: "Why is this channel the right first bet for your business specifically?",
          nextTeaser: "Next, you'll scout what your competitors are already doing on Google in this space.",
          tools: ["Notes app"],
          difficulty: "Starter",
          duration: "~11 min"
        },
        {
          id: "mkt-2",
          title: "Scout Your Google Competition",
          mission: "Search your business idea on Google and analyze your top 3 competitors.",
          description: "Why one blog post can pay you for years.",
          intro: "Search engine optimisation is how you appear on Google when someone searches. Get it right and you receive free customers for years. Ahrefs' beginner intro is the cleanest explanation on the internet.",
          whyItMatters: "Now that you've picked your channel, you need to know who's already winning attention in your space before you try to compete for it.",
          outcome: "Notes on your top 3 Google competitors.",
          videoUrl: yt("DvwS7cV9GmQ"),
          challenge: "Type your business idea into Google. Note the top 3 results \u2014 they are your competition.",
          builderTip: "Check what keywords are in their page titles \u2014 that's a free clue to what Google ranks them for.",
          builderTips: [
            "Look at how long their top pages are \u2014 long, useful content often ranks best.",
            "Note what questions they answer that you could answer better."
          ],
          mistakes: [
            "Assuming there's no competition just because you haven't searched yet.",
            "Copying competitor content word-for-word instead of improving on it."
          ],
          skills: ["SEO basics", "Competitive analysis"],
          resources: [
            { label: "Ahrefs SEO for Beginners", url: "https://ahrefs.com/seo" },
            { label: "Google Search", url: "https://www.google.com/" }
          ],
          reflection: "What gap did you spot that your top 3 competitors are missing?",
          nextTeaser: "Next, you'll start building a direct channel to customers no algorithm controls \u2014 email.",
          tools: ["Google Search"],
          difficulty: "Starter",
          duration: "~12 min"
        },
        {
          id: "mkt-3",
          title: "Build Your First Email List",
          mission: "Create a free MailerLite account and start your first contact list.",
          description: "The channel no one can shut down on you.",
          intro: "Every KSh 1 spent on email returns about KSh 40. Email isn't dead \u2014 it's just boring, and that's why it works. Build a small list early and own a direct line to your customers no algorithm can take away.",
          whyItMatters: "Competitors won't own your email list \u2014 this mission gives you a direct channel to customers, independent of the search rankings you just studied.",
          outcome: "A live MailerLite account with one empty list ready to fill.",
          videoUrl: yt("J0CEiuOfON0"),
          challenge: "Sign up for MailerLite (free up to 1,000 contacts). Create your first list.",
          builderTip: "Add a simple signup form link to your Instagram bio so people can join your list today.",
          builderTips: [
            "Name your list clearly so future-you knows exactly who's on it.",
            "Draft a simple 'welcome' email now so new subscribers get an instant reply."
          ],
          mistakes: [
            "Building the list but never actually asking anyone to join it.",
            "Overcomplicating the signup process instead of using one simple link."
          ],
          skills: ["Email marketing setup", "List building"],
          resources: [
            { label: "MailerLite", url: "https://www.mailerlite.com/" },
            { label: "HubSpot Email Marketing guide", url: "https://www.hubspot.com/products/marketing/email" }
          ],
          reflection: "Who is the very first person you'll invite to join this list?",
          nextTeaser: "Next, you'll get crystal clear on exactly who that list \u2014 and all your marketing \u2014 is for.",
          tools: ["MailerLite"],
          difficulty: "Builder",
          duration: "~14 min"
        },
        {
          id: "mkt-4",
          title: "Define Your One Ideal Customer",
          mission: "Write a detailed profile of the exact person you're marketing to.",
          description: "Beyond tactics \u2014 into strategy.",
          intro: "Tactics change every year \u2014 TikTok today, something else next year. But the underlying art of marketing \u2014 empathy, positioning, storytelling \u2014 never changes. Neil Patel covers what stays the same.",
          whyItMatters: "Your list and channel only work if they're speaking to the right person \u2014 this mission defines exactly who that is so every message actually lands.",
          outcome: "A written ideal-customer profile: age, struggle, where they hang out online.",
          videoUrl: yt("h95cQkEWBx0"),
          challenge: "Write down: who is your ONE ideal customer? Age, struggle, where they hang out online.",
          builderTip: "Give your ideal customer a name \u2014 'Student Sarah' \u2014 it makes every future marketing decision faster.",
          builderTips: [
            "Base the profile on a real person you know, not a made-up stereotype.",
            "List their biggest daily frustration \u2014 that's often your best marketing angle."
          ],
          mistakes: [
            "Trying to market to 'everyone' instead of one specific person.",
            "Describing demographics only, without describing their actual struggle."
          ],
          skills: ["Customer profiling", "Positioning"],
          resources: [
            { label: "Neil Patel \u2014 Marketing Fundamentals", url: "https://neilpatel.com/what-is-digital-marketing/" },
            { label: "HubSpot Buyer Persona tool", url: "https://www.hubspot.com/make-my-persona" }
          ],
          reflection: "How does knowing this one person change what you'll post or send them?",
          nextTeaser: "Next, you'll put all four missions to work by landing a free case-study client to prove your skills.",
          tools: ["Notes app"],
          difficulty: "Builder",
          duration: "~15 min",
          premium: true
        },
        {
          id: "mkt-5",
          title: "Land a Free Case Study Client",
          mission: "Offer to manage a friend's social account for free and prove your skills.",
          description: "From learning to earning.",
          intro: "You don't need a marketing degree. Most digital marketers learned online and built a portfolio of small wins. A single 'I grew this account from 0 to 1,000 followers' case study can get you hired.",
          whyItMatters: "This is where your channel choice, research, list, and customer profile all come together into real, provable results you can show future clients.",
          outcome: "A confirmed 30-day case study agreement with a real business.",
          videoUrl: yt("DoLzQN1m7sU"),
          challenge: "Offer to manage one social account for a friend's business \u2014 free \u2014 for 30 days. That's your case study.",
          builderTip: "Track before/after follower counts in a Google Sheet \u2014 that screenshot becomes your pitch later.",
          builderTips: [
            "Set clear expectations upfront \u2014 free for 30 days, then a real conversation about pay.",
            "Use the ideal customer profile you wrote to guide what you post for them."
          ],
          mistakes: [
            "Working for free indefinitely instead of setting a clear 30-day limit.",
            "Not tracking results, so you can't prove your impact afterward."
          ],
          skills: ["Portfolio building", "Client management", "Performance tracking"],
          resources: [
            { label: "Meta Business Suite", url: "https://business.facebook.com/" },
            { label: "Google Sheets", url: "https://www.google.com/sheets/about/" }
          ],
          reflection: "What result from these 30 days would you be proudest to show a future client?",
          nextTeaser: "With a real case study in hand, you're ready to pitch this exact service for paid work.",
          tools: ["Instagram or TikTok", "Google Sheets"],
          difficulty: "Advanced",
          duration: "~12 min",
          premium: true
        }
      ]
    },
    {
      id: "e-commerce",
      title: "E-Commerce",
      emoji: "\u{1F6D2}",
      tagline: "Sell products online",
      description: "Learn how to plan an online shop, choose products and work out basic costs.",
      searchKeywords: ["ecommerce", "shop", "store", "sell", "shopify", "online store"],
      featured: true,
      projectArc: {
        projectName: "Your first live online store with a real sale",
        promise: "By the end of this branch you'll have a product idea, a live Shopify store, a real listing, working shipping, and your first push for a sale.",
        whatsNext: [
          "Run a small paid ad to your best-selling product",
          "Collect and display your first customer reviews",
          "Add a second product to increase average order value"
        ]
      },
      lessons: [
        {
          id: "ecom-1",
          title: "Map Your 4-Piece Store",
          mission: "List 3 products you could realistically source or make and sell.",
          description: "The 4 pieces of any online store.",
          intro: "An online store is 4 simple things: a product, a website, a way to take payment, a way to deliver. In Kenya you can use Shopify, WooCommerce, or even a WhatsApp catalog to start.",
          whyItMatters: "This is the foundation of the whole branch \u2014 the product you shortlist here is what you'll actually build a store, listing, and sale around.",
          outcome: "A list of 3 realistic products you could sell from home.",
          videoUrl: yt("RWI59fC7Z48"),
          challenge: "List 3 products you could realistically source or make and sell from home.",
          builderTip: "Check M-Pesa Till or WhatsApp Business Catalog if you want to test demand before building a full site.",
          builderTips: [
            "Pick products you could source or make within a week, not months.",
            "Favor products you'd be excited to photograph and talk about."
          ],
          mistakes: [
            "Choosing products with sourcing that's too complicated to start with.",
            "Picking based on trends instead of things you can realistically deliver."
          ],
          skills: ["Product sourcing", "Feasibility thinking"],
          resources: [
            { label: "Shopify \u2014 Start Selling Online", url: "https://www.shopify.com/" },
            { label: "WhatsApp Business Catalog", url: "https://www.whatsapp.com/business/" }
          ],
          reflection: "Which of your 3 products could you actually deliver to a customer this week?",
          nextTeaser: "Next, you'll turn your top product idea into a real, live Shopify store.",
          tools: ["Notes app"],
          difficulty: "Starter",
          duration: "~15 min"
        },
        {
          id: "ecom-2",
          title: "Launch Your Shopify Trial",
          mission: "Start a free Shopify trial and set up your store name and homepage.",
          description: "From signup to live store.",
          intro: "Shopify is the most beginner-friendly way to launch a real store. The free trial lets you set up everything before you pay a cent. This walkthrough has helped thousands launch.",
          whyItMatters: "The product you chose last mission needs a home online \u2014 this is where your idea becomes a real, visitable storefront.",
          outcome: "A live Shopify trial store with a name and homepage.",
          videoUrl: yt("CpjAHpodQIk"),
          challenge: "Start the Shopify free trial. Set up your store name and homepage \u2014 that's enough today.",
          builderTip: "Skip around the video to just the 'store setup' section \u2014 you don't need to watch it start to finish.",
          builderTips: [
            "Choose a store name that matches the product you picked last mission.",
            "Keep the homepage simple \u2014 you can improve the design after your first sale."
          ],
          mistakes: [
            "Spending hours perfecting the homepage design before adding a single product.",
            "Picking a store name that's hard to spell or remember."
          ],
          skills: ["E-commerce platform setup"],
          resources: [
            { label: "Shopify free trial", url: "https://www.shopify.com/free-trial" },
            { label: "Shopify Help Center", url: "https://help.shopify.com/" }
          ],
          reflection: "Does your store name and homepage match the product you're planning to sell?",
          nextTeaser: "Next, you'll add your very first real product listing to this store.",
          tools: ["Shopify"],
          difficulty: "Starter",
          duration: "~15 min"
        },
        {
          id: "ecom-3",
          title: "List Your First Product",
          mission: "Add your first product with photos and a benefit-driven description.",
          description: "What separates a real store from a hobby site.",
          intro: "A pretty store doesn't sell \u2014 a CLEAR store sells. Good product photos, simple navigation, and trust signals like reviews and return policy matter more than fancy design.",
          whyItMatters: "Your store from last mission is still empty \u2014 this listing is the actual thing customers will click 'buy' on, so it needs to be clear and convincing.",
          outcome: "One live product listing with 3 photos, a title, and a description.",
          videoUrl: yt("GrP-sOgLNnM"),
          challenge: "Add your first product to your store with: 3 photos, a clear title, and a benefit-driven description.",
          builderTip: "Use Canva to clean up product photos with a plain background before uploading.",
          builderTips: [
            "Write the description around the benefit, not just the features.",
            "Take photos in natural daylight for the clearest, most trustworthy look."
          ],
          mistakes: [
            "Using blurry or dark photos that make the product look untrustworthy.",
            "Listing features only, without saying why the customer should care."
          ],
          skills: ["Product photography basics", "Persuasive writing"],
          resources: [
            { label: "Canva (free design tool)", url: "https://www.canva.com/" },
            { label: "Shopify product photography guide", url: "https://help.shopify.com/en/manual/products/product-media" }
          ],
          reflection: "Would you personally trust and buy from your own listing as a stranger?",
          nextTeaser: "Next, you'll make sure customers can actually check out by setting up shipping.",
          tools: ["Shopify", "Canva"],
          difficulty: "Builder",
          duration: "~15 min"
        },
        {
          id: "ecom-4",
          title: "Set Up Shipping Zones",
          mission: "Configure real shipping zones so customers can actually check out.",
          description: "Your reference manual.",
          intro: "Once you've launched, this guide fills the gaps \u2014 taxes, shipping zones, apps, abandoned cart emails. Treat it like a reference, not a one-sitting watch.",
          whyItMatters: "Your listing from last mission looks great, but without shipping set up, no customer can actually complete a purchase \u2014 this closes that gap.",
          outcome: "Working shipping zones for Nairobi and the rest of Kenya.",
          videoUrl: yt("EfFp_-Vzrkw"),
          challenge: "Set up your shipping zones (start with just 'Nairobi' and 'Rest of Kenya').",
          builderTip: "Skip to the 'Shipping' chapter in the video timestamps instead of watching the full hour.",
          builderTips: [
            "Keep shipping rates simple at first \u2014 flat rates are easiest for customers to understand.",
            "Test your own checkout as a customer to make sure it actually works."
          ],
          mistakes: [
            "Forgetting to set up shipping at all, blocking every checkout.",
            "Making shipping costs so high they scare off first-time buyers."
          ],
          skills: ["Store operations", "Checkout configuration"],
          resources: [
            { label: "Shopify Shipping setup guide", url: "https://help.shopify.com/en/manual/shipping" },
            { label: "Shopify Help Center", url: "https://help.shopify.com/" }
          ],
          reflection: "Did your test checkout go smoothly, or did you catch a mistake to fix?",
          nextTeaser: "With checkout working, next you'll push hard to get your very first real sale.",
          tools: ["Shopify"],
          difficulty: "Builder",
          duration: "~15 min",
          premium: true
        },
        {
          id: "ecom-5",
          title: "Get Your First Real Sale",
          mission: "Promote your store link today and push for one real stranger to buy.",
          description: "Stop tweaking. Start selling.",
          intro: "Your first sale is psychologically huge \u2014 and it almost never comes from ads. It comes from your WhatsApp status, your friends, a TikTok. Focus all your energy on getting ONE stranger to buy.",
          whyItMatters: "Every mission before this \u2014 product, store, listing, shipping \u2014 was preparation. This is the moment it all gets tested by a real customer with real money.",
          outcome: "Your store link posted publicly and shared for real feedback or a sale.",
          videoUrl: yt("4abNIEHj-10"),
          challenge: "Post your store link on WhatsApp status + one Instagram story today. Just once.",
          builderTip: "Add a small limited-time discount code for your first 10 buyers to push them to act now.",
          builderTips: [
            "Ask friends to share your link too \u2014 a little extra reach can lead to that first sale.",
            "Follow up with anyone who viewed but didn't buy \u2014 a gentle nudge often works."
          ],
          mistakes: [
            "Posting once and giving up if there's no immediate sale.",
            "Not tracking who clicked your link, missing a chance to follow up."
          ],
          skills: ["Launch promotion", "Urgency and offers"],
          resources: [
            { label: "Shopify \u2014 Marketing your store", url: "https://www.shopify.com/blog/ecommerce-marketing" },
            { label: "WhatsApp Business", url: "https://www.whatsapp.com/business/" }
          ],
          reflection: "What did you learn about your product from how people reacted to your post?",
          nextTeaser: "With one real sale (or close attempt) done, you're ready to start running small paid ads to grow further.",
          tools: ["Shopify", "WhatsApp", "Instagram"],
          difficulty: "Advanced",
          duration: "~12 min",
          premium: true
        }
      ]
    },
    {
      id: "personal-finance",
      title: "Personal Finance",
      emoji: "\u{1F4B0}",
      tagline: "Manage your money well",
      description: "Learn to budget, save and understand basic investing concepts, whatever your starting income.",
      searchKeywords: ["finance", "money", "save", "budget", "invest", "savings"],
      featured: true,
      projectArc: {
        projectName: "Your first working budget-to-investing system",
        promise: "By the end of this branch you'll have a real budget split, a spending record, your first locked savings, and a personal investing rule you'll actually follow.",
        whatsNext: [
          "Automate your 50/30/20 split every time you receive money",
          "Grow your locked savings into a proper emergency fund",
          "Open a real investment account with the option you researched"
        ]
      },
      lessons: [
        {
          id: "fin-1",
          title: "Split Your Money 50/30/20",
          mission: "Split a real amount of your money using the 50/30/20 rule.",
          description: "One rule, every income level.",
          intro: "The simplest budget on earth: 50% of income to needs, 30% to wants, 20% to savings. It works whether you earn KSh 2,000 a month or KSh 200,000. Master this once and stop being broke from confusion.",
          whyItMatters: "This split is the base of everything else in this branch \u2014 the savings portion here is exactly what you'll track and lock away in later missions.",
          outcome: "A real split of your last KSh 1,000 into needs, wants, and savings.",
          videoUrl: yt("OZQQMYfaBT4"),
          challenge: "Take your last KSh 1,000. Split it: KSh 500 needs, KSh 300 wants, KSh 200 savings.",
          builderTip: "Use 3 M-Pesa or physical envelopes labeled Needs, Wants, Savings to make the split visible.",
          builderTips: [
            "Do this split the moment money arrives, before you're tempted to spend it.",
            "Adjust the percentages slightly if needs genuinely take up more of your income."
          ],
          mistakes: [
            "Spending the 'savings' portion because it's not physically separated.",
            "Treating this as a one-time exercise instead of a repeatable habit."
          ],
          skills: ["Budgeting", "Money discipline"],
          resources: [
            { label: "M-Pesa", url: "https://www.safaricom.co.ke/personal/m-pesa" },
            { label: "50/30/20 rule explainer", url: "https://www.investopedia.com/50-30-20-rule/" }
          ],
          reflection: "How did it feel to physically separate your money into 3 clear buckets?",
          nextTeaser: "Next, you'll track exactly where your spending goes to see if your split matches reality.",
          tools: ["M-Pesa"],
          difficulty: "Starter",
          duration: "~10 min"
        },
        {
          id: "fin-2",
          title: "Track Every Shilling for a Day",
          mission: "Write down and total every shilling you spent yesterday.",
          description: "The skill that compounds for life.",
          intro: "Most adults wish someone taught them this at 16. Track every shilling for one month and you'll be shocked where it goes. Awareness alone fixes 50% of money problems.",
          whyItMatters: "This shows whether your 50/30/20 split from last mission actually matches your real spending, or if your 'wants' are quietly eating your savings.",
          outcome: "A written total of yesterday's spending, shilling by shilling.",
          videoUrl: yt("sNocjsSSRkE"),
          challenge: "Write down every shilling you spent yesterday. Total it.",
          builderTip: "Make a free Google Sheet with one row per expense \u2014 reuse it daily for a week.",
          builderTips: [
            "Include tiny purchases like snacks or airtime \u2014 they add up more than you think.",
            "Compare your total against your planned 50/30/20 split from last mission."
          ],
          mistakes: [
            "Rounding numbers instead of writing exact amounts.",
            "Only tracking big purchases and skipping small daily ones."
          ],
          skills: ["Expense tracking", "Financial awareness"],
          resources: [
            { label: "Google Sheets", url: "https://www.google.com/sheets/about/" },
            { label: "M-Pesa statement guide", url: "https://www.safaricom.co.ke/personal/m-pesa" }
          ],
          reflection: "What expense surprised you the most once you actually wrote it down?",
          nextTeaser: "Next, you'll take a small chunk of that awareness and actually lock it away to grow.",
          tools: ["Google Sheets"],
          difficulty: "Starter",
          duration: "~10 min"
        },
        {
          id: "fin-3",
          title: "Lock KSh 100 and Watch It Grow",
          mission: "Open an M-Shwari Lock Savings and lock your first KSh 100.",
          description: "Why starting today matters so much.",
          intro: "Money grows on money. KSh 1,000 saved every month at 10% becomes over KSh 2 million in 30 years. Compound interest rewards whoever starts earliest, not whoever earns most.",
          whyItMatters: "Now that you know exactly where your money goes, this mission puts a real amount out of reach so it can actually grow instead of leaking away.",
          outcome: "KSh 100 locked in M-Shwari Lock Savings for 1 month.",
          videoUrl: yt("Rm6UdfRs3gw"),
          challenge: "Open M-Shwari Lock Savings. Lock KSh 100 for 1 month \u2014 just to feel how it works.",
          builderTip: "Set the lock to auto-renew so the habit continues without you having to remember.",
          builderTips: [
            "Start small on purpose \u2014 the goal here is building the habit, not the amount.",
            "Increase the locked amount slightly each month as you get comfortable."
          ],
          mistakes: [
            "Breaking the lock early the first time you want extra spending money.",
            "Waiting to 'save more first' instead of starting with a small amount now."
          ],
          skills: ["Saving discipline", "Using financial tools"],
          resources: [
            { label: "M-Shwari", url: "https://www.safaricom.co.ke/personal/m-pesa/do-more-with-m-pesa/m-shwari" },
            { label: "Compound interest explainer", url: "https://www.investopedia.com/terms/c/compoundinterest.asp" }
          ],
          reflection: "How did it feel to have money you genuinely couldn't touch for a month?",
          nextTeaser: "Next, you'll go beyond saving and research a real way to make that money grow through investing.",
          tools: ["M-Shwari"],
          difficulty: "Builder",
          duration: "~12 min"
        },
        {
          id: "fin-4",
          title: "Research One Real Investment",
          mission: "Research and summarize one Kenyan investment option you could actually use.",
          description: "From saver to investor.",
          intro: "Saving protects your money. Investing GROWS it. Ali Abdaal's beginner guide explains index funds, stocks and what's actually worth your time when you're starting with little money.",
          whyItMatters: "You've proven you can lock away savings \u2014 now it's time to see how that saved money could actually grow faster through investing.",
          outcome: "A written summary of one Kenyan investment option and its returns.",
          videoUrl: yt("oO2SBxpzbmM"),
          challenge: "Research one Kenyan investment option \u2014 money market fund, T-bill, or Sanlam Money Market. Just learn what it is.",
          builderTip: "Compare at least 2 options' minimum deposit and interest rate side by side in a table.",
          builderTips: [
            "Check the minimum deposit \u2014 many options accept far less than you'd expect.",
            "Note any withdrawal rules so you know how locked-in your money would be."
          ],
          mistakes: [
            "Confusing an investment with a savings account \u2014 they behave differently.",
            "Chasing the highest advertised return without checking the real risk."
          ],
          skills: ["Investment literacy", "Comparing financial products"],
          resources: [
            { label: "Central Bank of Kenya \u2014 Treasury Bills", url: "https://www.centralbank.go.ke/securities/treasury-bills/" },
            { label: "Investopedia \u2014 Money Market Funds", url: "https://www.investopedia.com/terms/m/money-marketfund.asp" }
          ],
          reflection: "Would you feel comfortable putting your own money into the option you researched?",
          nextTeaser: "Next, you'll turn everything you've learned into one personal investing rule you'll follow for life.",
          tools: ["Google Sheets"],
          difficulty: "Builder",
          duration: "~15 min",
          premium: true
        },
        {
          id: "fin-5",
          title: "Write Your One Investing Rule",
          mission: "Commit to one personal investing rule you'll follow for life.",
          description: "Lock in the long view.",
          intro: "Mark Tilbury's video is one of the most respected beginner investing breakdowns on YouTube. By the end you'll understand index funds, diversification and why most 'get rich' YouTubers are wrong.",
          whyItMatters: "The investment option you researched last mission only helps if you actually stick with it \u2014 this rule is what turns knowledge into a lifelong habit.",
          outcome: "One written investing rule you commit to following.",
          videoUrl: yt("XG4AcjPtMiA"),
          challenge: "Write down one investing rule you'll stick to: e.g. 'I save 20% of every paycheck before spending'.",
          builderTip: "Pin the rule somewhere you check often \u2014 phone wallpaper works better than a hidden notebook.",
          builderTips: [
            "Make the rule specific and measurable, not just a vague good intention.",
            "Revisit and adjust the rule every few months as your income changes."
          ],
          mistakes: [
            "Writing a rule so strict you'll break it within a week.",
            "Never actually acting on the rule once it's written down."
          ],
          skills: ["Long-term thinking", "Personal commitment systems"],
          resources: [
            { label: "Investopedia \u2014 Index Funds explained", url: "https://www.investopedia.com/terms/i/indexfund.asp" },
            { label: "Notes app / phone reminders", url: "https://www.google.com/keep/" }
          ],
          reflection: "Is this a rule you can genuinely see yourself keeping 5 years from now?",
          nextTeaser: "With your budget, savings and investing rule in place, you're ready to open a real investment account and start growing your money for real.",
          tools: ["Notes app"],
          difficulty: "Advanced",
          duration: "~15 min",
          premium: true
        }
      ]
    }
  ]
};

// src/data/curriculum/creative.ts
var creative = {
  id: "creative",
  title: "Creative",
  emoji: "\u{1F3A8}",
  description: "Practise design, editing, animation, photography and music. Collect work you can share in a portfolio.",
  icon: "Palette",
  color: "hsl(var(--accent-purple))",
  branches: [
    {
      id: "graphic-design",
      title: "Graphic Design",
      emoji: "\u{1F3A8}",
      tagline: "Design logos, posters, social posts",
      description: "Practise designing logos, posters and social posts with tools such as Canva and Figma.",
      searchKeywords: ["design", "graphic", "logo", "poster", "canva", "photoshop"],
      featured: true,
      projectArc: {
        projectName: "A 3-piece brand portfolio",
        promise: "Work towards a reference library and three matching designs for a fictional client. Label the finished portfolio sample as a practice project.",
        whatsNext: [
          "Design for a real friend, family member, or local business for free to build a testimonial",
          "Learn Figma to move from templates to fully custom layouts",
          "Start a portfolio site on Behance or Adobe Portfolio to collect your work"
        ]
      },
      lessons: [
        {
          id: "design-1",
          title: "Steal Structure From 5 Designs You Love",
          mission: "Collect and break down 5 designs so you know exactly what 'good' looks like.",
          description: "Build your reference swipe file.",
          intro: "Study how existing designs use layout, colour and spacing. Save references and write down what makes each one work. Use those principles in your own original work rather than copying another designer's artwork.",
          whyItMatters: "This swipe file becomes the raw material for everything else in this branch. You can't spot design principles or build your own posts without first collecting proof of what already works.",
          outcome: "A folder of 5 saved designs with notes on what makes each one work.",
          videoUrl: yt("YqQx75OPRa0"),
          challenge: "Save 5 designs (logos, posters, posts) you love. Write one sentence per design on what they have in common.",
          builderTip: "Use Pinterest or Instagram Saved folders as your free swipe-file tool \u2014 search 'poster design' or 'logo design' to start.",
          builderTips: [
            "Create a dedicated Pinterest board called 'Swipe File' so it doesn't get lost among random pins.",
            "Save designs from different niches (fashion, food, tech) so you notice patterns instead of one style."
          ],
          mistakes: [
            "Saving only designs in your favorite color, which narrows what you learn from.",
            "Skipping the notes. Write down why a layout works so you can apply the same principle later."
          ],
          skills: ["Visual research", "Design analysis"],
          resources: [
            { label: "Pinterest", url: "https://www.pinterest.com" },
            { label: "Canva Design School", url: "https://www.canva.com/learn/" }
          ],
          reflection: "Which of your 5 saved designs surprised you most once you looked closely at it?",
          nextTeaser: "Next, you'll turn these saved designs into a checklist of 5 rules you can use on every project.",
          tools: ["Pinterest or Instagram"],
          difficulty: "Starter",
          duration: "~10 min"
        },
        {
          id: "design-2",
          title: "Spot the 5 Rules Behind Every Good Design",
          mission: "Identify alignment, contrast, repetition, hierarchy and white space in a real design.",
          description: "Learn the rules pros never break.",
          intro: "Start with five useful design principles: alignment, contrast, repetition, hierarchy and white space. Look for them in your references and practise using them deliberately.",
          whyItMatters: "Now that you have a swipe file from Mission 1, this mission teaches you to read it properly \u2014 turning 'I like this' into 'here's exactly why this works,' which you'll need the moment you start designing your own post.",
          outcome: "One design from your swipe file labeled with the principles it uses.",
          videoUrl: yt("a5KYlHNKQB8"),
          challenge: "Pick one saved design. Write down which of the 5 principles it leans on most and why it works.",
          builderTip: "Screenshot the design and annotate it in Canva using text boxes and arrows \u2014 it forces you to be specific.",
          builderTips: [
            "If you can't spot a principle, squint at the design \u2014 it hides detail and reveals layout structure.",
            "Compare two designs from your swipe file side by side to see which principle each relies on most."
          ],
          mistakes: [
            "Naming a principle without explaining why it's there \u2014 'it has contrast' isn't specific enough.",
            "Trying to find all 5 principles in one design when usually 2 or 3 do the heavy lifting."
          ],
          skills: ["Design principles", "Visual critique"],
          resources: [
            { label: "Canva Design School: Principles of Design", url: "https://www.canva.com/learn/design-elements-principles/" },
            { label: "Figma basics", url: "https://help.figma.com/hc/en-us" }
          ],
          reflection: "Which principle do you think you rely on least in your own taste, and why?",
          nextTeaser: "Next, you'll apply these rules yourself by designing your first real Instagram post in Canva.",
          tools: ["Canva"],
          difficulty: "Starter",
          duration: "~10 min"
        },
        {
          id: "design-3",
          title: "Design an Instagram Post in Canva",
          mission: "Create and export one real Instagram post using free Canva templates.",
          description: "Make your first real design.",
          intro: "Canva is free, browser-based, and used by real professionals \u2014 not just beginners. You'll drag, drop, and customize a template into something you'd actually post. This is your first shippable design.",
          whyItMatters: "You've studied great designs and named the rules behind them \u2014 now you put that knowledge into your own hands. This is the first thing you'll actually finish and ship in this branch.",
          outcome: "One exported Instagram post (JPG or PNG) about a topic you care about.",
          videoUrl: yt("jzWxBuvwuwQ"),
          challenge: "Open Canva, pick a template, and customize it into an Instagram post. Export it.",
          builderTip: "Search Canva's template library by the exact word 'Instagram Post' \u2014 it filters to the right size automatically.",
          builderTips: [
            "Pick a template that already uses the principles from Mission 2 (clear hierarchy, good contrast) so you're editing, not fighting the layout.",
            "Use Canva's free stock photos tab instead of hunting the internet for images."
          ],
          mistakes: [
            "Using too many fonts and colors on a first design \u2014 stick to what the template already has.",
            "Forgetting to export before closing the tab, losing the finished file."
          ],
          skills: ["Canva workflow", "Template customization", "Exporting for social media"],
          resources: [
            { label: "Canva Help Center", url: "https://www.canva.com/help/" },
            { label: "Canva Instagram Post templates", url: "https://www.canva.com/templates/?query=instagram-post" }
          ],
          reflection: "What's one thing you changed from the original template that made the post feel more 'you'?",
          nextTeaser: "Next, you'll redesign this exact post using only font changes to see how much power typography really has.",
          tools: ["Canva (free)"],
          difficulty: "Starter",
          duration: "~12 min"
        },
        {
          id: "design-4",
          title: "Fix a Design Using Only Fonts",
          mission: "Redesign your Instagram post by changing nothing but the typography.",
          description: "Pick fonts like a pro.",
          intro: "90% of beginner designs look off because of font choices, not layout. The fix: max 2 fonts \u2014 one bold for headings, one clean for body. Stick to fonts already inside Canva or Google Fonts.",
          whyItMatters: "You already have a finished post from Mission 3 \u2014 this mission proves that one lever (typography) can transform it without touching layout, which is a skill you'll lean on for the final portfolio piece.",
          outcome: "Two versions of the same post \u2014 before and after a font-only redesign.",
          videoUrl: yt("QrNi9FmdlxY"),
          challenge: "Duplicate your Instagram post from Mission 3. Change only the fonts. Compare both side by side.",
          builderTip: "In Canva, use the 'Font Pairing' suggestions that pop up when you select a text box \u2014 they're curated by designers.",
          builderTips: [
            "Limit yourself to 2 fonts max, even if Canva tempts you with more options.",
            "Use size and weight (bold vs regular) instead of a 3rd font to create contrast."
          ],
          mistakes: [
            "Picking two fonts that look almost identical, which reads as a mistake rather than a choice.",
            "Using a decorative script font for body text, which is hard to read at small sizes."
          ],
          skills: ["Typography pairing", "Visual hierarchy with text"],
          resources: [
            { label: "Google Fonts", url: "https://fonts.google.com" },
            { label: "Canva font combinations guide", url: "https://www.canva.com/learn/the-ultimate-guide-to-font-pairing/" }
          ],
          reflection: "Which version of your post looks more professional, and can you explain exactly why?",
          nextTeaser: "Next, you'll combine everything so far into a 3-piece portfolio for a fake client \u2014 your final project for this branch.",
          tools: ["Canva (free)"],
          difficulty: "Builder",
          duration: "~10 min",
          premium: true
        },
        {
          id: "design-5",
          title: "Build a 3-Piece Portfolio Around One Brand",
          mission: "Design 3 connected pieces for a fake client so you have a real portfolio sample.",
          description: "What clients actually want to see.",
          intro: "Clients don't hire your CV \u2014 they hire your portfolio. 3 strong, connected pieces beat 20 random ones. Pick a fake brief: a coffee shop, a gym, a music artist \u2014 and design as if they hired you.",
          whyItMatters: "Every skill from this branch \u2014 reading references, applying design rules, using Canva, and choosing fonts \u2014 comes together here to produce the one thing that actually gets you hired: a consistent, professional portfolio piece.",
          outcome: "3 matching designs (e.g. poster, logo, social post) for one fake brand, exported and ready to share.",
          videoUrl: yt("8M0qxamf1rE"),
          challenge: "Pick one fake client (coffee shop, gym, artist). Design 3 pieces that share the same colors and fonts.",
          builderTip: "Lock your color palette first using Canva's 'Brand Kit' (free tier) so all 3 pieces stay visually consistent.",
          builderTips: [
            "Write a one-line fake brief for your client before designing, so all 3 pieces stay on-message.",
            "Reuse the same 2 fonts you picked in Mission 4 across all 3 designs for consistency."
          ],
          mistakes: [
            "Designing 3 pieces that don't visually match, which defeats the point of a portfolio.",
            "Picking a client idea so complex you never finish all 3 pieces."
          ],
          skills: ["Brand consistency", "Portfolio building", "Client-style briefing"],
          resources: [
            { label: "Canva Brand Kit", url: "https://www.canva.com/help/brand-kit/" },
            { label: "Behance (share your portfolio)", url: "https://www.behance.net" }
          ],
          reflection: "Looking at your 3 pieces together, do they look like they came from the same designer? Why or why not?",
          nextTeaser: "You've got a real portfolio now \u2014 next, try designing for a real person or business to earn your first testimonial.",
          tools: ["Canva (free)"],
          difficulty: "Advanced",
          duration: "~15 min",
          premium: true
        }
      ]
    },
    {
      id: "video-editing",
      title: "Video Editing",
      emoji: "\u{1F3AC}",
      tagline: "Edit videos people watch",
      description: "Learn to trim clips, arrange footage and add simple effects using editing software.",
      searchKeywords: ["video", "edit", "editing", "capcut", "davinci", "premiere", "youtube"],
      featured: true,
      projectArc: {
        projectName: "A polished short video, edited on two tools",
        promise: "By the end of this branch you'll have one video taken from raw phone clips all the way to a tightened, sound-designed cut \u2014 then rebuilt inside a laptop-grade editor.",
        whatsNext: [
          "Edit a video for a friend's event or a local business for free practice",
          "Learn color grading inside DaVinci Resolve",
          "Start posting consistently on YouTube Shorts, TikTok, or Reels to build an audience"
        ]
      },
      lessons: [
        {
          id: "edit-1",
          title: "Count the Cuts in a Viral Video",
          mission: "Analyze a short video's cut rate to understand how editors keep people watching.",
          description: "Understand the real job.",
          intro: "Editing is storytelling with cuts. A good editor turns 30 minutes of raw footage into a 3-minute video people watch to the end. Speed isn't the skill \u2014 knowing what to cut is.",
          whyItMatters: "Before you touch editing software, you need to understand what editing actually does to keep viewers watching. This analysis is the mental model you'll use in every mission that follows.",
          outcome: "A cut-count breakdown of one video's first 30 seconds.",
          videoUrl: yt("g9G218IncLw"),
          challenge: "Watch a short YouTube video or Reel. Count every cut in the first 30 seconds. Write the number down.",
          builderTip: "Use the video's playback speed control (0.25x) to catch fast cuts you'd otherwise miss.",
          builderTips: [
            "Pick a video in a niche you actually enjoy so you stay motivated during the count.",
            "Compare a fast-paced Reel to a slower YouTube vlog \u2014 the cut rate difference is huge."
          ],
          mistakes: [
            "Only counting obvious cuts and missing quick jump cuts between similar shots.",
            "Watching at normal speed and losing count halfway through."
          ],
          skills: ["Shot analysis", "Pacing awareness"],
          resources: [
            { label: "YouTube", url: "https://www.youtube.com" },
            { label: "Instagram Reels", url: "https://www.instagram.com/reels/" }
          ],
          reflection: "Did the number of cuts surprise you? What did that tell you about how fast attention moves online?",
          nextTeaser: "Next, you'll stop analyzing and start editing \u2014 stitching your own phone clips into your first video.",
          tools: ["YouTube or Instagram"],
          difficulty: "Starter",
          duration: "~10 min"
        },
        {
          id: "edit-2",
          title: "Edit Your First Video on Your Phone",
          mission: "Stitch 3 phone clips into one video using CapCut.",
          description: "Edit your first video on your phone.",
          intro: "CapCut is free, runs on any phone, and is what most TikTok and Reels editors actually use. You can do 80% of pro editing without ever touching a laptop.",
          whyItMatters: "You now understand why cuts matter \u2014 this mission is where you make your first ones. This raw video becomes the project you'll keep refining for the rest of the branch.",
          outcome: "One exported video combining 3 clips from your phone.",
          videoUrl: yt("P51CqlPOE_w"),
          challenge: "Install CapCut. Import any 3 clips from your phone, arrange them, and export the result.",
          builderTip: "Use CapCut's 'Auto Cut' feature to instantly trim silence and dead space from your clips.",
          builderTips: [
            "Pick clips that are already interesting on their own \u2014 editing can't save boring footage.",
            "Keep your first project under 30 seconds so it's easy to finish."
          ],
          mistakes: [
            "Trying to add effects and transitions before the basic cut order even works.",
            "Forgetting to export in the right aspect ratio for where you'll post it."
          ],
          skills: ["Basic timeline editing", "Clip arranging", "Exporting video"],
          resources: [
            { label: "CapCut", url: "https://www.capcut.com" },
            { label: "How to use CapCut", url: "https://www.capcut.com/resource/how-to-use-capcut" }
          ],
          reflection: "What was harder than you expected \u2014 choosing the clips, or arranging them?",
          nextTeaser: "Next, you'll take this exact video and cut it down by 30% to make it hold attention better.",
          tools: ["CapCut (free, phone app)"],
          difficulty: "Starter",
          duration: "~12 min"
        },
        {
          id: "edit-3",
          title: "Cut Your Video 30% Shorter",
          mission: "Re-edit your CapCut video to remove every boring moment.",
          description: "Make videos that hold attention.",
          intro: "Cuts hide boredom. B-roll (extra footage layered over the main shot) keeps eyes engaged. Pacing \u2014 when to slow down vs speed up \u2014 separates amateur from pro work.",
          whyItMatters: "You made a working video in Mission 2 \u2014 now you make it good, by ruthlessly cutting the boring parts. This tighter cut is what you'll add sound to next.",
          outcome: "A tighter, re-edited version of your video that's at least 30% shorter.",
          videoUrl: yt("ivhHHoLXy4s"),
          challenge: "Re-edit your Mission 2 video. Cut anything boring. Aim to make it 30% shorter than the original.",
          builderTip: "In CapCut, use the 'Speed' tool to speed through slow parts instead of deleting them entirely \u2014 keeps context.",
          builderTips: [
            "Watch your video muted first \u2014 if you're bored without sound, that section needs cutting.",
            "Trim from both the start and end of each clip, not just the middle."
          ],
          mistakes: [
            "Cutting so aggressively the story stops making sense.",
            "Only trimming the beginning of clips and ignoring dragging endings."
          ],
          skills: ["Pacing", "Ruthless trimming", "Story-focused editing"],
          resources: [
            { label: "How to use CapCut", url: "https://www.capcut.com/resource/how-to-use-capcut" }
          ],
          reflection: "What's the single cut that improved your video the most?",
          nextTeaser: "Next, you'll prove that sound alone can make or break this same video.",
          tools: ["CapCut (free)"],
          difficulty: "Builder",
          duration: "~10 min"
        },
        {
          id: "edit-4",
          title: "Save a Video With Sound Alone",
          mission: "Add music and one sound effect to prove audio can save a video.",
          description: "Why audio matters more than video.",
          intro: "Bad video with great audio is watchable. Great video with bad audio gets closed in 5 seconds. Free music and clean sound design matter more than 4K footage.",
          whyItMatters: "Your video is tight from Mission 3, but silent footage still feels unfinished. Adding music and sound effects here is what turns your cut into something people actually enjoy watching.",
          outcome: "Your video with background music and at least one sound effect added.",
          videoUrl: yt("Wcxw3BPSt3A"),
          challenge: "Add background music and one sound effect to your edited video from Mission 3.",
          builderTip: "CapCut's built-in sound library and YouTube's free Audio Library both have copyright-safe tracks you can use anywhere.",
          builderTips: [
            "Match the music's energy to your video's pacing \u2014 fast cuts pair better with upbeat tracks.",
            "Lower the music volume under any spoken dialogue so it doesn't compete."
          ],
          mistakes: [
            "Using copyrighted music that gets your video muted or taken down when posted.",
            "Setting music volume too loud, drowning out sound effects or speech."
          ],
          skills: ["Sound design basics", "Copyright-safe sourcing", "Audio mixing"],
          resources: [
            { label: "YouTube Audio Library", url: "https://www.youtube.com/audiolibrary" },
            { label: "CapCut sound library (in-app)", url: "https://www.capcut.com" }
          ],
          reflection: "How different does your video feel with sound compared to silent?",
          nextTeaser: "Next, you'll rebuild this same video inside DaVinci Resolve \u2014 the free tool real films are edited in.",
          tools: ["CapCut (free)", "YouTube Audio Library"],
          difficulty: "Builder",
          duration: "~10 min",
          premium: true
        },
        {
          id: "edit-5",
          title: "Open DaVinci Resolve, the Free Hollywood Tool",
          mission: "Install DaVinci Resolve and rebuild your video on a laptop-grade free editor.",
          description: "Step up to laptop editing.",
          intro: "DaVinci Resolve is what real films are edited in \u2014 and the full version is free forever. If you want to edit on a laptop, this is the honest upgrade path, not pirated software.",
          whyItMatters: "You've built a full video on your phone \u2014 this final mission takes that same finished project and moves it to the tool professionals use, so you're ready to grow beyond CapCut.",
          outcome: "DaVinci Resolve installed, with your video imported and one cut made inside it.",
          videoUrl: yt("SrJOE2pEp7A"),
          challenge: "Download DaVinci Resolve (free). Import your CapCut video and make at least one edit inside it.",
          builderTip: "Resolve is heavier than CapCut \u2014 export your CapCut project as MP4 first, then drag it straight into Resolve's Media Pool.",
          builderTips: [
            "Give your laptop a minute to load Resolve the first time \u2014 it's a much bigger program than CapCut.",
            "Start in the 'Cut' page inside Resolve, not 'Edit' \u2014 it's the simplified timeline built for beginners."
          ],
          mistakes: [
            "Importing a huge, uncompressed video file that lags the whole timeline.",
            "Getting overwhelmed by every panel at once instead of starting with just cutting."
          ],
          skills: ["Laptop-based editing", "Tool migration", "Timeline fundamentals in Resolve"],
          resources: [
            { label: "DaVinci Resolve download", url: "https://www.blackmagicdesign.com/products/davinciresolve" },
            { label: "DaVinci Resolve support & docs", url: "https://www.blackmagicdesign.com/support/family/davinci-resolve-and-fusion" }
          ],
          reflection: "Now that you've used both CapCut and Resolve, which feels better for your workflow, and why?",
          nextTeaser: "You've gone from raw clips to a laptop-edited video \u2014 next, try color grading or editing for someone else's project.",
          tools: ["DaVinci Resolve (free, laptop)"],
          difficulty: "Advanced",
          duration: "~15 min",
          premium: true
        }
      ]
    },
    {
      id: "blender-3d",
      title: "Blender & 3D Design",
      emoji: "\u{1F9CA}",
      tagline: "Create 3D art and models",
      description: "Use Blender to practise modelling, lighting and creating simple 3D scenes.",
      searchKeywords: ["blender", "3d", "modeling", "animation", "render", "sculpting"],
      featured: true,
      projectArc: {
        projectName: "A lit, rendered 3D object you publish publicly",
        promise: "By the end of this branch you'll go from installing Blender to publishing a rendered, lit, modeled object of your own \u2014 a real piece for a 3D portfolio.",
        whatsNext: [
          "Model a more complex scene with multiple objects",
          "Learn basic animation to make your model move",
          "Join r/blender or a Discord community to get feedback on future renders"
        ]
      },
      lessons: [
        {
          id: "blender-1",
          title: "Install the Free Tool Studios Actually Use",
          mission: "Download and install Blender, the free 3D software behind real studio work.",
          description: "Meet the free tool studios actually use.",
          intro: "Blender is 100% free, runs on most laptops, and is used to make professional animations, films, and game assets. The famous 'Donut Tutorial' has launched thousands of careers \u2014 you're starting on the same path.",
          whyItMatters: "Everything you build in this branch \u2014 shortcuts, models, lighting, renders \u2014 happens inside Blender, so getting it installed correctly is the first non-negotiable step.",
          outcome: "Blender installed and opened on your laptop.",
          videoUrl: yt("Be_9yovWwWA"),
          challenge: "Download Blender (free) from blender.org and install it. Just open it once \u2014 no need to build anything yet.",
          builderTip: "Blender.org always has the official, virus-free download \u2014 never download Blender from third-party sites.",
          builderTips: [
            "Check your laptop meets Blender's minimum requirements before installing to avoid crashes later.",
            "Pick the 'LTS' (long-term support) version for the most stable experience as a beginner."
          ],
          mistakes: [
            "Downloading Blender from a random search result instead of the official site.",
            "Panicking at the default interface instead of just clicking around for a few minutes first."
          ],
          skills: ["Software installation", "3D tool setup"],
          resources: [
            { label: "Blender official download", url: "https://www.blender.org/download/" },
            { label: "Blender Manual", url: "https://docs.blender.org/manual/en/latest/" }
          ],
          reflection: "What's your first impression of Blender's interface \u2014 exciting or intimidating, and why?",
          nextTeaser: "Next, you'll learn the only 6 shortcuts you need to stop feeling lost in that interface.",
          tools: ["Blender (free)"],
          difficulty: "Starter",
          duration: "~12 min"
        },
        {
          id: "blender-2",
          title: "Learn the 6 Shortcuts You Actually Need",
          mission: "Practice the 6 core Blender shortcuts on the default cube until they're automatic.",
          description: "Stop being scared of the UI.",
          intro: "Blender looks scary \u2014 buttons everywhere. But you only need 6 shortcuts to start: G (grab), R (rotate), S (scale), Tab (edit mode), middle-mouse (orbit), scroll (zoom). Ignore everything else for now.",
          whyItMatters: "Now that Blender is installed, these 6 shortcuts are the controls you'll use in every mission from here \u2014 modeling, lighting, and rendering are impossible without them feeling automatic.",
          outcome: "Comfort moving, rotating and scaling an object using only keyboard shortcuts.",
          videoUrl: yt("1jHZC9b1BxE"),
          challenge: "Open Blender. Practice G, R, S on the default cube. Orbit and zoom around it until it feels natural.",
          builderTip: "Keep one hand on the shortcut keys and the other on the mouse at all times \u2014 that's how every fast Blender artist works.",
          builderTips: [
            "Practice typing a number after G, R or S (like G then X then 2) to move precisely along an axis.",
            "Press Ctrl+Z liberally \u2014 undo is your safety net while learning shortcuts."
          ],
          mistakes: [
            "Using the on-screen menus for everything instead of building shortcut muscle memory.",
            "Forgetting which axis (X, Y, Z) you're moving on and getting frustrated with 'random' results."
          ],
          skills: ["Blender navigation", "Keyboard shortcut fluency"],
          resources: [
            { label: "Blender Manual: Basic Controls", url: "https://docs.blender.org/manual/en/latest/editors/3dview/navigate/index.html" }
          ],
          reflection: "Which of the 6 shortcuts felt most natural, and which will need more practice?",
          nextTeaser: "Next, you'll put these shortcuts to work modeling your first real object from scratch.",
          tools: ["Blender (free)"],
          difficulty: "Starter",
          duration: "~12 min"
        },
        {
          id: "blender-3",
          title: "Model One Real Object",
          mission: "Build one simple, recognizable 3D object from scratch and save it.",
          description: "Build something you can show.",
          intro: "3D modeling is just pushing vertices, edges and faces around until they look like something. Start simple \u2014 a mug, a chair, a sword. Don't aim for realism, aim for recognizable.",
          whyItMatters: "With the shortcuts from Mission 2 now in your hands, this is where you build the actual object you'll light and render in the missions ahead \u2014 the centerpiece of your final project.",
          outcome: "A saved .blend file containing one simple modeled object.",
          videoUrl: yt("SyMLR4Me-xM"),
          challenge: "Model one simple object: a mug, table, or pencil. Save your .blend file when done.",
          builderTip: "Use Blender's Modifiers panel (like 'Bevel' or 'Subdivision Surface') to smooth edges without manually adding geometry.",
          builderTips: [
            "Start from a basic shape (cube, cylinder) closest to your object's overall form before adding detail.",
            "Save your file early and often \u2014 Ctrl+S becomes a habit fast in Blender."
          ],
          mistakes: [
            "Trying to model something too complex for a first object, like a full character.",
            "Forgetting to save the .blend file, losing progress after closing Blender."
          ],
          skills: ["Basic 3D modeling", "Vertex/edge/face editing"],
          resources: [
            { label: "Blender Manual: Modeling", url: "https://docs.blender.org/manual/en/latest/modeling/index.html" },
            { label: "Blender Guru (Donut Tutorial)", url: "https://www.youtube.com/@blenderguru" }
          ],
          reflection: "What part of your object took the most attempts to get right?",
          nextTeaser: "Next, you'll make this exact model look real by adding lighting and material.",
          tools: ["Blender (free)"],
          difficulty: "Builder",
          duration: "~15 min"
        },
        {
          id: "blender-4",
          title: "Make Your Model Look Real With Light",
          mission: "Add lighting and a material to your model, then render one still image.",
          description: "Make your 3D look real.",
          intro: "A great model with bad lighting looks fake. A simple model with good lighting looks real. Three-point lighting and one material will instantly upgrade every render you make.",
          whyItMatters: "The object you modeled in Mission 3 is still flat and grey \u2014 this mission is what actually makes it look like a real, finished thing worth showing, right before you publish it.",
          outcome: "One rendered still image of your lit, materialed model.",
          videoUrl: yt("Aj4MHm499Hk"),
          challenge: "Add one light and one material to your model from Mission 3. Render a still image.",
          builderTip: "Download a free HDRI environment map from Poly Haven \u2014 it gives instant realistic lighting with zero setup.",
          builderTips: [
            "Try moving your light source around before rendering \u2014 angle changes the mood completely.",
            "Use the 'Rendered' viewport shading mode to preview lighting changes live, before doing a full render."
          ],
          mistakes: [
            "Using only one light with no fill, leaving half the object in harsh shadow.",
            "Skipping materials entirely and rendering a flat grey object."
          ],
          skills: ["Lighting fundamentals", "Materials & shading", "Rendering"],
          resources: [
            { label: "Poly Haven (free HDRIs)", url: "https://polyhaven.com" },
            { label: "Blender Manual: Lighting", url: "https://docs.blender.org/manual/en/latest/render/lights/index.html" }
          ],
          reflection: "How much did lighting alone change the way your model looks compared to Mission 3?",
          nextTeaser: "Next, you'll export this render and publish it publicly to get real feedback.",
          tools: ["Blender (free)", "Poly Haven (free HDRIs)"],
          difficulty: "Builder",
          duration: "~14 min",
          premium: true
        },
        {
          id: "blender-5",
          title: "Publish Your First 3D Render",
          mission: "Export your render and post it publicly to get real feedback.",
          description: "Get your art seen.",
          intro: "ArtStation, Instagram and r/blender are where 3D artists get noticed. One clean render with good lighting beats five rushed ones. Post consistently and feedback makes you better fast.",
          whyItMatters: "You've modeled and lit a real object \u2014 this final step turns it from a private file into a public piece of work that can start earning you feedback, followers, or even clients.",
          outcome: "A PNG render posted publicly on any platform you choose.",
          videoUrl: yt("5cOHqoIqQnw"),
          challenge: "Export your render as PNG. Post it anywhere \u2014 Instagram, WhatsApp status, or ArtStation.",
          builderTip: "Add the hashtag #b3d on Instagram or Twitter/X \u2014 it's the tag the Blender community actually searches.",
          builderTips: [
            "Write one line about what you learned making it \u2014 context makes people engage more.",
            "Post at a time your friends or followers are actually online, not just whenever you finish."
          ],
          mistakes: [
            "Not posting at all out of fear it's not 'good enough' \u2014 every artist's first post looks like a first post.",
            "Exporting at a tiny resolution that looks blurry once uploaded."
          ],
          skills: ["Publishing creative work", "Getting feedback", "Building a public portfolio"],
          resources: [
            { label: "ArtStation", url: "https://www.artstation.com" },
            { label: "r/blender", url: "https://www.reddit.com/r/blender/" }
          ],
          reflection: "How did it feel to put your work in front of other people?",
          nextTeaser: "You've published your first render \u2014 next, try modeling a full scene or bringing your object to life with animation.",
          tools: ["Blender (free)", "Instagram or ArtStation"],
          difficulty: "Advanced",
          duration: "~12 min",
          premium: true
        }
      ]
    },
    {
      id: "animation",
      title: "Animation",
      emoji: "\u2728",
      tagline: "Bring drawings to life",
      description: "Start with simple 2D animation exercises using free tools.",
      searchKeywords: ["animation", "animate", "cartoon", "motion", "2d"],
      featured: true,
      projectArc: {
        projectName: "A short animated clip made across phone and laptop tools",
        promise: "By the end of this branch you'll go from spotting animation principles in movies to producing your own walking, waving character \u2014 and previewing the laptop tools for what's next.",
        whatsNext: [
          "Animate a longer scene with a background and a second character",
          "Add lip-sync so your character can talk",
          "Try Blender's Grease Pencil for a full 2D short film project"
        ]
      },
      lessons: [
        {
          id: "anim-1",
          title: "Spot the 12 Principles in a Real Cartoon",
          mission: "Identify 3 of animation's 12 core principles in a movie clip you already know.",
          description: "The DNA of all animation.",
          intro: "Every Pixar, Disney and anime animator learns the same 12 principles \u2014 squash & stretch, anticipation, timing. This is the best free crash course on the internet. Watch it once, spot these forever.",
          whyItMatters: "Before you animate anything yourself, you need to see what makes animation feel alive. These principles are the checklist you'll use in every animation you make for the rest of this branch.",
          outcome: "3 identified animation principles from a real movie clip, written down.",
          videoUrl: yt("haa7n3UGyDc"),
          challenge: "Pick any animated movie clip. Identify 3 of the 12 principles in action and note where you saw them.",
          builderTip: "Pause on single frames during fast movement \u2014 you'll clearly see 'squash and stretch' exaggeration that's invisible at full speed.",
          builderTips: [
            "Pick a clip with clear physical action (a jump, a fall) \u2014 principles are easier to spot in big movement.",
            "Rewatch the clip twice: once for story, once purely watching the motion."
          ],
          mistakes: [
            "Trying to spot all 12 principles at once instead of focusing on 3.",
            "Choosing a very short or static clip with little movement to analyze."
          ],
          skills: ["Motion analysis", "Animation vocabulary"],
          resources: [
            { label: "Animator's Survival Kit summary (12 Principles)", url: "https://www.youtube.com/results?search_query=12+principles+of+animation" }
          ],
          reflection: "Which principle do you think will be hardest for you to actually animate yourself?",
          nextTeaser: "Next, you'll animate your very first motion \u2014 a bouncing ball \u2014 using these exact principles.",
          tools: ["Any video app"],
          difficulty: "Starter",
          duration: "~12 min"
        },
        {
          id: "anim-2",
          title: "Animate a Bouncing Ball on Your Phone",
          mission: "Create a classic 12-frame bouncing ball animation using only your phone.",
          description: "Your studio fits in your pocket.",
          intro: "FlipaClip is a free app that lets you animate frame-by-frame on a phone. No tablet, no laptop, no excuses. It's how many working animators got their start.",
          whyItMatters: "The bouncing ball is the classic first animation exercise because it forces you to apply squash & stretch and timing from Mission 1 in the simplest possible form.",
          outcome: "A 12-frame bouncing ball animation saved in FlipaClip.",
          videoUrl: yt("fAf38GpZa3Y"),
          challenge: "Download FlipaClip. Create a 12-frame animation of a bouncing ball \u2014 the classic first exercise.",
          builderTip: "Turn on Onion Skin in FlipaClip's settings \u2014 it shows your previous frame as a faded guide, making motion way easier to draw.",
          builderTips: [
            "Squash the ball flatter on impact frames and stretch it taller mid-air for believable bounce.",
            "Space your frames closer together at the top of the bounce and further apart near the ground \u2014 that's timing."
          ],
          mistakes: [
            "Spacing every frame evenly, which makes the ball look robotic instead of bouncy.",
            "Forgetting to squash the ball on impact, losing the sense of weight."
          ],
          skills: ["Frame-by-frame animation", "Squash and stretch", "Timing"],
          resources: [
            { label: "FlipaClip", url: "https://flipaclip.com" }
          ],
          reflection: "Does your ball feel like it has real weight, or does it float unnaturally? Why?",
          nextTeaser: "Next, you'll level up from a ball to a full character that walks and waves.",
          tools: ["FlipaClip (free, phone app)"],
          difficulty: "Starter",
          duration: "~15 min"
        },
        {
          id: "anim-3",
          title: "Animate a Character That Walks and Waves",
          mission: "Build and export a 5-second character animation with two actions.",
          description: "From doodle to short film.",
          intro: "Now that you've made a bouncing ball, this covers layers, onion-skin, sound and exporting properly. By the end you'll have everything needed for a 30-second short film on your phone.",
          whyItMatters: "The timing and weight skills from your bouncing ball now apply to something with a story \u2014 a character performing two actions \u2014 bringing you a real step closer to a finished animated clip.",
          outcome: "A 5-second exported animation of a character walking then waving.",
          videoUrl: yt("_qhYMKzPQjE"),
          challenge: "Make a 5-second animation with a character that walks, then waves. Export it as a video file.",
          builderTip: "Use separate layers for the body and limbs in FlipaClip \u2014 it lets you redraw an arm without redrawing the whole character.",
          builderTips: [
            "Keep your character design simple (stick figure or basic shapes) so you can focus on motion, not detail.",
            "Animate the walk cycle first, then add the wave as a separate short section."
          ],
          mistakes: [
            "Drawing a highly detailed character that takes too long to redraw every frame.",
            "Not using layers, forcing you to redraw the whole body for tiny movements."
          ],
          skills: ["Character animation", "Layering", "Exporting animated video"],
          resources: [
            { label: "FlipaClip tutorials", url: "https://www.youtube.com/results?search_query=flipaclip+tutorial" }
          ],
          reflection: "What was harder \u2014 animating the walk or the wave, and why?",
          nextTeaser: "Next, you'll explore Krita's laptop-based animation timeline \u2014 the natural next step up from your phone.",
          tools: ["FlipaClip (free)"],
          difficulty: "Builder",
          duration: "~14 min"
        },
        {
          id: "anim-4",
          title: "Explore Krita's Free Animation Timeline",
          mission: "Install Krita on a laptop and open its real animation timeline.",
          description: "Step up to the laptop.",
          intro: "Krita is fully free, runs on any laptop, and includes a real animation timeline. If you ever move from phone to laptop, this is where to go next \u2014 without paying anything.",
          whyItMatters: "You've proven you can animate on a phone \u2014 this mission previews the more powerful laptop workflow you'll eventually want for longer, more detailed animations.",
          outcome: "Krita installed with 10 minutes of hands-on brush and timeline exploration.",
          videoUrl: yt("oXMCmiT_wxA"),
          challenge: "Download Krita (free). Open it, explore the brushes, and open the animation timeline panel.",
          builderTip: "Krita has built-in animation templates under File > New \u2014 start from one instead of a blank canvas to save setup time.",
          builderTips: [
            "Try Krita's onion skin docker \u2014 it works similarly to FlipaClip's but with more controls.",
            "Use a mouse or trackpad first if you don't have a drawing tablet \u2014 you can still learn the timeline."
          ],
          mistakes: [
            "Expecting Krita to feel exactly like FlipaClip \u2014 give the new layout time to click.",
            "Ignoring the animation-specific panels and only exploring the drawing tools."
          ],
          skills: ["Laptop-based animation tools", "Krita interface basics"],
          resources: [
            { label: "Krita official docs", url: "https://docs.krita.org" },
            { label: "Krita download", url: "https://krita.org/en/download/" }
          ],
          reflection: "What feels better on a laptop than it did on your phone, and what feels harder?",
          nextTeaser: "Next, you'll preview Blender's Grease Pencil \u2014 a full 2D animation studio hiding inside a 3D tool.",
          tools: ["Krita (free, laptop)"],
          difficulty: "Builder",
          duration: "~15 min",
          premium: true
        },
        {
          id: "anim-5",
          title: "Open Blender's Free 2D Animation Studio",
          mission: "Install Blender and preview its Grease Pencil 2D animation workflow.",
          description: "Free, professional, future-proof.",
          intro: "Blender's Grease Pencil turns the famous 3D tool into a full 2D animation studio. Studios use it for hybrid 2D/3D work, and it's 100% free forever \u2014 the natural next step after Krita.",
          whyItMatters: "After exploring Krita's timeline, this final mission shows you the professional ceiling for 2D animation \u2014 a free tool studios actually use \u2014 so you know exactly where to go next.",
          outcome: "Blender installed with the Grease Pencil workspace opened at least once.",
          videoUrl: yt("ZkqZRe9IXQ8"),
          challenge: "Install Blender (free). Open it, switch to the '2D Animation' template, and watch the first 10 minutes of the tutorial.",
          builderTip: "Blender's '2D Animation' start screen (choose it at launch) sets up Grease Pencil automatically \u2014 skip the manual setup.",
          builderTips: [
            "Don't worry about understanding every panel \u2014 just get familiar with where drawing and timeline tools live.",
            "If Blender feels heavy, that's normal \u2014 it's a bigger step up than Krita was from FlipaClip."
          ],
          mistakes: [
            "Trying to learn all of Blender at once instead of sticking to the 2D Animation template.",
            "Giving up because the interface looks different from Krita or FlipaClip."
          ],
          skills: ["Grease Pencil basics", "Tool progression awareness"],
          resources: [
            { label: "Blender Manual: Grease Pencil", url: "https://docs.blender.org/manual/en/latest/grease_pencil/index.html" },
            { label: "Blender download", url: "https://www.blender.org/download/" }
          ],
          reflection: "Across FlipaClip, Krita and Blender, which tool do you want to keep animating in, and why?",
          nextTeaser: "You've explored phone, laptop, and studio-grade tools \u2014 next, try animating a longer scene with a background and dialogue.",
          tools: ["Blender (free)"],
          difficulty: "Advanced",
          duration: "~15 min",
          premium: true
        }
      ]
    },
    {
      id: "photography",
      title: "Photography",
      emoji: "\u{1F4F8}",
      tagline: "Shoot great photos",
      description: "Practise composition and lighting with a phone or camera you already have.",
      searchKeywords: ["photo", "photography", "camera", "shoot", "picture"],
      featured: true,
      projectArc: {
        projectName: "A themed 5-photo portfolio, shot and edited",
        promise: "By the end of this branch you'll go from testing basic light and composition to shooting and editing a themed 5-photo set you can actually share as a portfolio.",
        whatsNext: [
          "Shoot a themed set for a friend's small business for free practice",
          "Learn manual camera settings if you upgrade beyond a phone",
          "Post consistently on Instagram to build a following around your style"
        ]
      },
      lessons: [
        {
          id: "photo-1",
          title: "Shoot the Same Object in 3 Lights",
          mission: "Photograph one object under 3 different lighting conditions to see what changes.",
          description: "Your phone is enough \u2014 really.",
          intro: "The phone in your pocket is enough to take stunning photos. Lighting, composition and timing matter way more than the camera body itself. This mission proves it with one simple test.",
          whyItMatters: "Light is the single biggest factor in every photo you'll ever take \u2014 this mission gives you first-hand proof, and every future mission in this branch builds on this understanding.",
          outcome: "3 photos of the same object shot in morning, midday and evening light.",
          videoUrl: yt("_ZYGsx1i5L8"),
          challenge: "Take 3 photos of the same object with: morning light, midday light, evening light. Compare them.",
          builderTip: "Golden hour (an hour after sunrise or before sunset) gives the softest, most flattering light for free \u2014 plan around it.",
          builderTips: [
            "Keep the object and camera angle identical across all 3 shots so light is the only variable.",
            "Shoot near a window for an easy indoor version if you can't wait for different times of day."
          ],
          mistakes: [
            "Changing the object's position between shots, making the comparison unfair.",
            "Shooting all 3 photos on the same overcast day, which hides the lighting differences."
          ],
          skills: ["Understanding natural light", "Controlled comparison shooting"],
          resources: [
            { label: "Google: golden hour calculator", url: "https://www.google.com/search?q=golden+hour+calculator" }
          ],
          reflection: "Which lighting condition made the object look best, and what surprised you about the difference?",
          nextTeaser: "Next, you'll use gridlines to start framing your shots more intentionally.",
          tools: ["Any smartphone camera"],
          difficulty: "Starter",
          duration: "~10 min"
        },
        {
          id: "photo-2",
          title: "Shoot 5 Photos Using Gridlines",
          mission: "Turn on your camera's gridlines and shoot 5 more intentional photos.",
          description: "Quick wins for today.",
          intro: "Practical mobile photography techniques \u2014 angle, gridlines, HDR, portrait mode \u2014 are quick wins you can apply immediately on your walk to school or work.",
          whyItMatters: "Now that you understand light, this mission adds the second big lever \u2014 framing \u2014 using a tool that's already built into your phone and free to turn on.",
          outcome: "5 photos shot with gridlines turned on.",
          videoUrl: yt("HXIVNdp_SoM"),
          challenge: "Turn on gridlines in your camera app. Take 5 photos using them to guide your framing.",
          builderTip: "Most phones hide gridlines under Camera Settings > Grid \u2014 turn it on once and it stays on forever.",
          builderTips: [
            "Try placing your subject on different grid intersections to see which feels most natural.",
            "Shoot the same scene with the subject centered vs on a gridline for comparison."
          ],
          mistakes: [
            "Forgetting the gridlines are just a guide, not a strict rule for every photo.",
            "Only shooting horizontal photos and skipping vertical framing practice."
          ],
          skills: ["Camera settings", "Basic framing"],
          resources: [
            { label: "Google: how to turn on camera gridlines", url: "https://www.google.com/search?q=how+to+turn+on+camera+gridlines" }
          ],
          reflection: "Did using gridlines change how you naturally frame a shot, even without thinking about it?",
          nextTeaser: "Next, you'll test one specific gridline rule \u2014 the rule of thirds \u2014 head-to-head against centering your subject.",
          tools: ["Any smartphone camera"],
          difficulty: "Starter",
          duration: "~10 min"
        },
        {
          id: "photo-3",
          title: "Prove the Rule of Thirds Works",
          mission: "Shoot the same subject centered vs off-center and compare which looks better.",
          description: "One rule, every shot.",
          intro: "If you learn only one composition rule, learn this one. Divide the frame into a 3x3 grid and place your subject on the lines or intersections \u2014 instantly more interesting photos.",
          whyItMatters: "You've been using gridlines loosely \u2014 this mission proves exactly why they matter with a direct side-by-side test, cementing the composition habit you'll use in your final portfolio.",
          outcome: "10 photos total: 5 using rule of thirds, 5 with subject dead-center, compared side by side.",
          videoUrl: yt("I1OK3yeuO_s"),
          challenge: "Take 5 photos using rule of thirds. Then 5 with subject dead-center. Decide which set looks better.",
          builderTip: "Your phone's gridlines from Mission 2 double as rule-of-thirds guides \u2014 line your subject up on an intersection point.",
          builderTips: [
            "Try the same subject and background for both sets so the composition is the only difference.",
            "Ask a friend to pick their favorite from each pair without telling them which rule was used."
          ],
          mistakes: [
            "Changing the subject or background between the two sets, making the test unfair.",
            "Assuming rule of thirds always wins \u2014 sometimes centering works better for symmetry."
          ],
          skills: ["Rule of thirds", "A/B comparison thinking"],
          resources: [
            { label: "Google: rule of thirds examples", url: "https://www.google.com/search?q=rule+of+thirds+photography+examples" }
          ],
          reflection: "Did the rule of thirds actually win for you, or did centered work better in some shots?",
          nextTeaser: "Next, you'll learn to edit your favorite shot in Snapseed to make it look even better.",
          tools: ["Any smartphone camera"],
          difficulty: "Builder",
          duration: "~12 min"
        },
        {
          id: "photo-4",
          title: "Turn a 6/10 Photo Into an 8/10 With Snapseed",
          mission: "Edit one photo in Snapseed and post a visible before/after.",
          description: "Free edits that look paid.",
          intro: "A great edit can turn a decent phone shot into a portfolio piece. Snapseed is Google's free pro-grade editor, and it runs even on entry-level Android phones.",
          whyItMatters: "You now know how to shoot with good light and composition \u2014 this mission adds the final lever, editing, so your best shot from Mission 3 can look genuinely portfolio-ready.",
          outcome: "A posted before/after comparison of one edited photo.",
          videoUrl: yt("WB-NrT-XyG0"),
          challenge: "Pick one of your photos. Edit it in Snapseed: tune image, crop, selective brightness. Post the before/after.",
          builderTip: "Snapseed's 'Selective' tool lets you brighten just one part of a photo (like a face) without touching the rest \u2014 use it first.",
          builderTips: [
            "Edit in small steps and compare to the original often \u2014 it's easy to overdo contrast and saturation.",
            "Crop last, after other adjustments, so you can see the final framing clearly."
          ],
          mistakes: [
            "Over-editing until the photo looks unnatural or fake.",
            "Skipping the crop tool, leaving distracting elements in frame."
          ],
          skills: ["Photo editing", "Selective adjustments", "Before/after presentation"],
          resources: [
            { label: "Snapseed (Google Play)", url: "https://play.google.com/store/apps/details?id=com.niksoftware.snapseed" },
            { label: "Snapseed (App Store)", url: "https://apps.apple.com/app/snapseed/id439438619" }
          ],
          reflection: "What single edit made the biggest difference between your before and after?",
          nextTeaser: "Next, you'll bring shooting and editing together into one final themed portfolio.",
          tools: ["Snapseed (free)"],
          difficulty: "Builder",
          duration: "~12 min",
          premium: true
        },
        {
          id: "photo-5",
          title: "Shoot a 5-Photo Mini Portfolio",
          mission: "Shoot and select 5 themed photos as your first shareable portfolio.",
          description: "From hobby to portfolio.",
          intro: "A deeper dive into professional-quality phone photography \u2014 settings and staging. Bring it all together and start posting work people would actually pay for.",
          whyItMatters: "This mission combines everything \u2014 light, composition, and editing \u2014 into the one thing that actually matters: a consistent, themed set of photos you can proudly show off as your first portfolio.",
          outcome: "A themed 5-photo set (food, friends, or nature) ready to share as a portfolio.",
          videoUrl: yt("d8EkwAOKtU0"),
          challenge: "Shoot a small series of 5 photos around one theme (food, friends, nature). That's your first mini-portfolio.",
          builderTip: "Keep all 5 photos in the same edit style (same Snapseed filter or tone) so the set looks intentional, not random.",
          builderTips: [
            "Pick your theme before shooting so every photo works toward the same feel.",
            "Shoot more than 5 and pick your strongest 5 \u2014 editing down is part of building a good portfolio."
          ],
          mistakes: [
            "Mixing unrelated themes in one set, which makes the portfolio feel scattered.",
            "Editing each photo differently instead of keeping a consistent style across the set."
          ],
          skills: ["Portfolio curation", "Consistent visual style", "Theme-based shooting"],
          resources: [
            { label: "Instagram (share your set)", url: "https://www.instagram.com" },
            { label: "Snapseed (free)", url: "https://play.google.com/store/apps/details?id=com.niksoftware.snapseed" }
          ],
          reflection: "Looking at your 5 photos together, do they tell one clear visual story?",
          nextTeaser: "You've got a real photo portfolio now \u2014 next, try shooting for a friend's business or event to build real-world experience.",
          tools: ["Any smartphone camera", "Snapseed (free)"],
          difficulty: "Advanced",
          duration: "~15 min",
          premium: true
        }
      ]
    },
    {
      id: "music-production",
      title: "Music Production",
      emoji: "\u{1F3B5}",
      tagline: "Make your own beats",
      description: "Make a short piece of music using tools such as BandLab or GarageBand.",
      searchKeywords: ["music", "beats", "produce", "song", "audio", "fl studio"],
      featured: true,
      projectArc: {
        projectName: "A finished, exported and shared original song",
        promise: "By the end of this branch you'll go from your very first sound in BandLab to a fully arranged, mixed, and exported MP3 you've shared with someone else.",
        whatsNext: [
          "Produce a beat in a different genre to stretch your range",
          "Learn basic mixing and mastering to make your tracks sound louder and cleaner",
          "Collaborate with a singer or rapper on BandLab's online community"
        ]
      },
      lessons: [
        {
          id: "music-1",
          title: "Make Your First Sound in BandLab",
          mission: "Open BandLab on your phone and play through one drum pattern.",
          description: "Your studio is in your pocket.",
          intro: "You don't need a studio or a laptop. BandLab is a free app that lets you produce real songs directly on your phone \u2014 drums, melodies, vocals, mixing. It's how thousands of producers started.",
          whyItMatters: "This is your very first hands-on moment inside a real production tool \u2014 everything you build for the rest of this branch happens inside this same app, on this same account.",
          outcome: "BandLab installed with one drum pattern played through.",
          videoUrl: yt("0QSigM67sDE"),
          challenge: "Download BandLab. Open it and tap through one drum kit pattern.",
          builderTip: "BandLab syncs your project to the cloud automatically \u2014 you can start on your phone and finish later on a laptop for free.",
          builderTips: [
            "Create your free account first so your project saves automatically as you go.",
            "Try a few different drum kits before settling on one \u2014 they each have a different feel."
          ],
          mistakes: [
            "Skipping account creation and losing your first project when you close the app.",
            "Overthinking the drum pattern \u2014 this mission is just about pressing play and exploring."
          ],
          skills: ["Music app navigation", "Basic beat exploration"],
          resources: [
            { label: "BandLab", url: "https://www.bandlab.com" },
            { label: "BandLab Help Center", url: "https://help.bandlab.com" }
          ],
          reflection: "What surprised you about how much BandLab can do from just a phone?",
          nextTeaser: "Next, you'll build your first real project by layering a drum loop with an instrument.",
          tools: ["BandLab (free, phone app)"],
          difficulty: "Starter",
          duration: "~10 min"
        },
        {
          id: "music-2",
          title: "Build a 2-Track Project in BandLab",
          mission: "Create a project with a drum loop and one instrument track layered together.",
          description: "Learn the tool properly.",
          intro: "BandLab's official walkthrough covers every panel: tracks, effects, the mix editor. Take it slow \u2014 pause and try each thing as you go so it actually sticks.",
          whyItMatters: "You played your first sound in Mission 1 \u2014 now you build your first real project structure, layering tracks, which is the exact skill you'll need to finish a full beat next.",
          outcome: "One BandLab project with 2 tracks: a drum loop and an instrument.",
          videoUrl: yt("NmUaIoydldg"),
          challenge: "Create a project. Add at least 2 tracks (a drum loop and one instrument).",
          builderTip: "Use BandLab's free built-in Loop Library first \u2014 it's faster than recording your own sounds while you're learning the layout.",
          builderTips: [
            "Pick loops in the same key or vibe so they naturally sound good together.",
            "Mute and unmute each track individually to hear how they interact."
          ],
          mistakes: [
            "Adding too many tracks at once and losing track of what each one does.",
            "Ignoring the mix editor entirely, leaving one track way louder than the other."
          ],
          skills: ["Multi-track layering", "Using loop libraries", "Basic mixing"],
          resources: [
            { label: "BandLab Help Center", url: "https://help.bandlab.com" }
          ],
          reflection: "How did adding a second track change the feel of your project compared to just drums?",
          nextTeaser: "Next, you'll take this exact project structure and push it all the way to a finished 30-second beat.",
          tools: ["BandLab (free)"],
          difficulty: "Starter",
          duration: "~14 min"
        },
        {
          id: "music-3",
          title: "Finish One 30-Second Beat",
          mission: "Produce and finish a complete 30-second beat from scratch.",
          description: "From silence to a finished beat.",
          intro: "Theory is fun, but making something is better. This walks you through producing a complete beat from scratch in BandLab's free web studio. By the end you'll have something real to post.",
          whyItMatters: "You've got the layering skills from Mission 2 \u2014 now the challenge is finishing something completely, which is a different (and harder) skill than just experimenting.",
          outcome: "One finished 30-second beat saved inside BandLab.",
          videoUrl: yt("S96P06ml8Cg"),
          challenge: "Finish ONE 30-second beat. Doesn't matter if it's bad. Just finish it.",
          builderTip: "Set a timer for 20 minutes and force yourself to stop tweaking \u2014 finishing beats fast is the actual skill, not perfecting one forever.",
          builderTips: [
            "Start with drums, then bass, then one melody \u2014 building in that order avoids overwhelm.",
            "Lower your standards for this one \u2014 'finished and imperfect' beats 'perfect and never done'."
          ],
          mistakes: [
            "Endlessly tweaking one sound instead of moving forward to finish the full 30 seconds.",
            "Trying to make something complex instead of something complete."
          ],
          skills: ["Finishing a project", "Basic beat arrangement", "Time-boxing creative work"],
          resources: [
            { label: "BandLab", url: "https://www.bandlab.com" }
          ],
          reflection: "What made you want to keep tweaking instead of calling it finished \u2014 and did you fight that urge?",
          nextTeaser: "Next, you'll make a new beat that matches the key of one of your favorite songs.",
          tools: ["BandLab (free)"],
          difficulty: "Builder",
          duration: "~14 min"
        },
        {
          id: "music-4",
          title: "Make a Beat in the Same Key as Your Favorite Song",
          mission: "Find a song's key and produce a new beat that matches it.",
          description: "The shortcut to better-sounding music.",
          intro: "Andrew Huang teaches more usable music theory in 30 minutes than most schools teach in a term. Scales, chords, keys \u2014 explained so you can apply them to a beat tonight.",
          whyItMatters: "You know how to finish a beat from Mission 3 \u2014 this mission makes your next one sound noticeably more musical by borrowing the key of a song you already love.",
          outcome: "One new beat produced in the same musical key as a favorite song.",
          videoUrl: yt("oU4i59Mf8Yo"),
          challenge: "Find the key of one of your favourite songs (Google it or use a key-finder app). Make one beat in that same key.",
          builderTip: "Search '[song name] key' on Google \u2014 sites like Tunebat give you the exact key and BPM for almost any song instantly.",
          builderTips: [
            "Match the BPM (tempo) too, not just the key, for an even closer feel to the reference song.",
            "Use BandLab's key-aware instruments so wrong notes are harder to hit by accident."
          ],
          mistakes: [
            "Only matching the key but ignoring tempo, which makes the vibe feel off.",
            "Copying the melody too closely instead of just borrowing the key as a starting point."
          ],
          skills: ["Applied music theory", "Working in a key", "Reference-based production"],
          resources: [
            { label: "Tunebat (key & BPM finder)", url: "https://tunebat.com" },
            { label: "BandLab", url: "https://www.bandlab.com" }
          ],
          reflection: "Did knowing the key make the beat easier or harder to produce than Mission 3's freeform beat?",
          nextTeaser: "Next, you'll take a beat like this one all the way to a fully arranged, exported, shareable song.",
          tools: ["BandLab (free)", "Tunebat or similar key-finder"],
          difficulty: "Builder",
          duration: "~15 min",
          premium: true
        },
        {
          id: "music-5",
          title: "Export and Share a Finished Song",
          mission: "Arrange, mix and export one full beat as a shareable MP3.",
          description: "Finish a real, postable song.",
          intro: "Putting it all together: arranging, mixing, exporting. Once you can finish a song from idea to MP3, you're a producer \u2014 not a beginner.",
          whyItMatters: "This final mission takes everything from this branch \u2014 layering, finishing, and working in a key \u2014 and turns it into the one thing that actually counts: a real, shareable song other people can listen to.",
          outcome: "One MP3 file exported and shared with at least one other person.",
          videoUrl: yt("6sLGYiRXEqs"),
          challenge: "Export one of your beats as an MP3. Share it with one friend or on your WhatsApp status.",
          builderTip: "Export at 320kbps in BandLab's export settings \u2014 it's the free tier's highest quality and sounds noticeably better on speakers.",
          builderTips: [
            "Arrange your beat with an intro, build-up, and outro instead of one repeating loop.",
            "Listen on phone speakers and headphones before exporting \u2014 mixes sound different on each."
          ],
          mistakes: [
            "Exporting at a low quality setting, making the track sound worse than it actually is.",
            "Never sharing the finished song out of fear of judgment \u2014 sharing is the whole point."
          ],
          skills: ["Arrangement", "Exporting audio", "Sharing finished creative work"],
          resources: [
            { label: "BandLab Help Center", url: "https://help.bandlab.com" }
          ],
          reflection: "How did it feel to send a song you made to someone else for the first time?",
          nextTeaser: "You've finished and shared a real song \u2014 next, try producing in a new genre or collaborating with another artist on BandLab.",
          tools: ["BandLab (free)"],
          difficulty: "Advanced",
          duration: "~15 min",
          premium: true
        }
      ]
    }
  ]
};

// src/data/curriculum/index.ts
var categories = [technology, business, creative];

// src/lib/mcp/tools/list-categories.ts
var list_categories_default = defineTool({
  name: "list_categories",
  title: "List learning categories",
  description: "List CareerSourcer's learning categories and their branches (id, title, featured status, lesson count).",
  inputSchema: {},
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: () => {
    const summary = categories.map((c) => ({
      id: c.id,
      title: c.title,
      description: c.description,
      branches: c.branches.map((b) => ({
        id: b.id,
        title: b.title,
        tagline: b.tagline,
        featured: b.featured,
        lessons: b.lessons.length
      }))
    }));
    return {
      content: [{ type: "text", text: JSON.stringify(summary, null, 2) }],
      structuredContent: { categories: summary }
    };
  }
});

// src/lib/mcp/tools/get-branch.ts
import { defineTool as defineTool2 } from "npm:@lovable.dev/mcp-js@0.24.0";
import { z as z2 } from "npm:zod@^4.4.3";
var get_branch_default = defineTool2({
  name: "get_branch",
  title: "Get branch details",
  description: "Get a branch (learning track) with its full lesson list \u2014 titles, intros, video URLs, and challenges.",
  inputSchema: {
    categoryId: z2.string().describe("Category id, e.g. 'technology'."),
    branchId: z2.string().describe("Branch id, e.g. 'web-development'.")
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: ({ categoryId, branchId }) => {
    const category = categories.find((c) => c.id === categoryId);
    const branch = category?.branches.find((b) => b.id === branchId);
    if (!branch) {
      return {
        content: [{ type: "text", text: `Branch not found: ${categoryId}/${branchId}` }],
        isError: true
      };
    }
    return {
      content: [{ type: "text", text: JSON.stringify(branch, null, 2) }],
      structuredContent: { branch }
    };
  }
});

// src/lib/mcp/tools/get-my-progress.ts
import { createClient } from "npm:@supabase/supabase-js@^2.106.1";
import { defineTool as defineTool3 } from "npm:@lovable.dev/mcp-js@0.24.0";
function supabaseForUser(ctx) {
  return createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_ANON_KEY,
    {
      global: { headers: { Authorization: `Bearer ${ctx.getToken()}` } },
      auth: { persistSession: false, autoRefreshToken: false }
    }
  );
}
var get_my_progress_default = defineTool3({
  name: "get_my_progress",
  title: "Get my progress",
  description: "Get the signed-in user's CareerSourcer progress: selected path, completed sessions, current streak, and streak days.",
  inputSchema: {},
  annotations: { readOnlyHint: true, openWorldHint: false },
  handler: async (_input, ctx) => {
    if (!ctx.isAuthenticated()) {
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    }
    const supabase = supabaseForUser(ctx);
    const { data, error } = await supabase.from("user_progress").select("selected_path, completed_sessions, streak_current, streak_last_date, streak_days").eq("user_id", ctx.getUserId()).maybeSingle();
    if (error) {
      return { content: [{ type: "text", text: error.message }], isError: true };
    }
    const progress = data ?? {
      selected_path: null,
      completed_sessions: [],
      streak_current: 0,
      streak_last_date: null,
      streak_days: []
    };
    return {
      content: [{ type: "text", text: JSON.stringify(progress, null, 2) }],
      structuredContent: { progress }
    };
  }
});

// src/lib/mcp/tools/search-pool.ts
import { createClient as createClient2 } from "npm:@supabase/supabase-js@^2.106.1";
import { defineTool as defineTool4 } from "npm:@lovable.dev/mcp-js@0.24.0";
import { z as z3 } from "npm:zod@^4.4.3";
function supabaseForUser2(ctx) {
  return createClient2(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_ANON_KEY,
    {
      global: { headers: { Authorization: `Bearer ${ctx.getToken()}` } },
      auth: { persistSession: false, autoRefreshToken: false }
    }
  );
}
var search_pool_default = defineTool4({
  name: "search_pool",
  title: "Search collaboration pool",
  description: "Search the CareerSourcer collaboration pool for other users. Optionally filter by branch id (e.g. 'web-development') or a free-text query matched against display name, headline, and bio.",
  inputSchema: {
    branch: z3.string().nullable().describe("Optional branch id to filter by (e.g. 'game-development')."),
    query: z3.string().nullable().describe("Optional free-text search over name/headline/bio."),
    limit: z3.number().int().min(1).max(50).nullable().describe("Max results (default 20).")
  },
  annotations: { readOnlyHint: true, openWorldHint: false },
  handler: async ({ branch, query, limit }, ctx) => {
    if (!ctx.isAuthenticated()) {
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    }
    const supabase = supabaseForUser2(ctx);
    let q = supabase.from("pool_profiles").select("user_id, display_name, headline, bio, branches, looking_for, contact_link, updated_at").order("updated_at", { ascending: false }).limit(limit ?? 20);
    if (branch) q = q.contains("branches", [branch]);
    if (query) q = q.or(`display_name.ilike.%${query}%,headline.ilike.%${query}%,bio.ilike.%${query}%`);
    const { data, error } = await q;
    if (error) {
      return { content: [{ type: "text", text: error.message }], isError: true };
    }
    return {
      content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
      structuredContent: { profiles: data ?? [] }
    };
  }
});

// src/lib/mcp/tools/upsert-pool-profile.ts
import { createClient as createClient3 } from "npm:@supabase/supabase-js@^2.106.1";
import { defineTool as defineTool5 } from "npm:@lovable.dev/mcp-js@0.24.0";
import { z as z4 } from "npm:zod@^4.4.3";
function supabaseForUser3(ctx) {
  return createClient3(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_ANON_KEY,
    {
      global: { headers: { Authorization: `Bearer ${ctx.getToken()}` } },
      auth: { persistSession: false, autoRefreshToken: false }
    }
  );
}
var upsert_pool_profile_default = defineTool5({
  name: "upsert_my_pool_profile",
  title: "Create or update my pool profile",
  description: "Create or update the signed-in user's collaboration pool profile so others can find them.",
  inputSchema: {
    display_name: z4.string().min(1).max(60),
    headline: z4.string().max(120).nullable(),
    bio: z4.string().max(600).nullable(),
    branches: z4.array(z4.string()).describe("Branch ids the user is interested in."),
    looking_for: z4.string().max(300).nullable(),
    contact_link: z4.string().max(300).nullable().describe("URL, email, or handle.")
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  handler: async (input, ctx) => {
    if (!ctx.isAuthenticated()) {
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    }
    const supabase = supabaseForUser3(ctx);
    const { data, error } = await supabase.from("pool_profiles").upsert(
      {
        user_id: ctx.getUserId(),
        display_name: input.display_name,
        headline: input.headline,
        bio: input.bio,
        branches: input.branches,
        looking_for: input.looking_for,
        contact_link: input.contact_link
      },
      { onConflict: "user_id" }
    ).select().maybeSingle();
    if (error) {
      return { content: [{ type: "text", text: error.message }], isError: true };
    }
    return {
      content: [{ type: "text", text: "Pool profile saved." }],
      structuredContent: { profile: data }
    };
  }
});

// src/lib/mcp/index.ts
var projectRef = "vgpeuihrkwwrckhzoemw";
var mcp_default = defineMcp({
  name: "careersourcer-mcp",
  title: "CareerSourcer MCP",
  version: "0.1.0",
  instructions: "Tools for CareerSourcer: browse learning categories/branches, read the signed-in user's progress and streak, and search or update collaboration pool profiles.",
  auth: auth.oauth.issuer({
    issuer: `https://${projectRef}.supabase.co/auth/v1`,
    acceptedAudiences: "authenticated"
  }),
  tools: [list_categories_default, get_branch_default, get_my_progress_default, search_pool_default, upsert_pool_profile_default]
});

// lovable-mcp-supabase-entry.ts
import { createSupabaseHandler } from "npm:@lovable.dev/mcp-js@0.24.0/stacks/supabase";
Deno.serve(createSupabaseHandler(mcp_default, { functionName: "mcp" }));
