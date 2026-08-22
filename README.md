# 📋 Teacher Portal — Homework & Parent Communication

A web-based tool for teachers to manage classes, assign homework, track student progress, and communicate with parents via email — all in one place. Built with Firebase and the Gmail API.

## ✨ Features

- **Google Sign-In** — Secure authentication with school Google accounts
- **Class Management** — Create, view, and manage multiple classes with real-time stats (students, homework, overdue items)
- **Homework Tracking** — Add homework with titles, due dates, and descriptions; mark as completed; expand each item to see per-student completion checkboxes
- **Student Management** — Add students individually, in bulk, or import from Excel/CSV with parent contact info; inline editing of parent details
- **Progress Matrix** — Visual grid showing completion status per student per homework assignment, with color-coded percentages
- **Parent Email Communication** — Compose and send personalized emails to parents via Gmail, with built-in quick templates, custom templates, and `{{name}}` placeholders
- **Excel/CSV Import/Export** — Import homework or students from spreadsheets; export homework and progress matrices as `.xlsx` files
- **Admin Panel** — Manage class templates, email templates, and admin/teacher accounts (visible to authorized admins only)
- **Email Log** — View a history of sent emails
- **Efficient Sync** — Classes, homework, and students sync in real time; completion records load only when a homework checklist or the Progress tab is opened

## 🚀 Live Demo

[Add your deployed URL here]

## 🛠️ Tech Stack

| Technology | Purpose |
|---|---|
| **Firebase Auth** | Google Sign-In authentication |
| **Cloud Firestore** | Real-time NoSQL database |
| **Gmail API** | Send emails via the teacher's Gmail account |
| **SheetJS (xlsx)** | Excel/CSV parsing and export |
| **Vanilla JavaScript** (ES Modules) | Frontend logic |
| **CSS Custom Properties** | Styling with a clean, modern design system |
| **Google Fonts (Inter)** | Typography |

## 📦 Project Structure

```
├── index.html           # Main HTML — login, dashboard, class detail, admin panel
├── style.css            # Complete stylesheet with design system (variables, layout, components)
├── app.js               # Application logic — auth, Firestore CRUD, email, import/export
├── firestore.rules      # Ownership-enforcing Firestore security rules
├── firebase.json        # Firebase CLI configuration for deploying the rules
├── config.example.js    # (create this) Firebase config template
└── README.md            # This file
```

## 🔧 Setup

### Prerequisites

- A Google Cloud project with **Firebase** and **Gmail API** enabled
- A Firebase Web App registered

### 1. Firebase Setup

1. Go to the [Firebase Console](https://console.firebase.google.com/) and create a project (or use an existing one).
2. Enable **Authentication** → **Google** provider.
3. Enable **Cloud Firestore** (choose your region).
4. Enable **Gmail API** in the Google Cloud console for your project.
5. Register a **Web App** in Firebase to get your config object.

### 2. Configuration

1. Copy `config.example.js` to `config.js`:
   ```bash
   cp config.example.js config.js
   ```
2. Fill in your Firebase config values:
   ```js
   window.CONFIG = {
     firebaseConfig: {
       apiKey: "YOUR_API_KEY",
       authDomain: "YOUR_PROJECT.firebaseapp.com",
       projectId: "YOUR_PROJECT",
       storageBucket: "YOUR_PROJECT.appspot.com",
       messagingSenderId: "YOUR_SENDER_ID",
       appId: "YOUR_APP_ID"
     },
     adminEmail: "admin@school.edu" // optional primary admin email
   };
   ```

### 3. Firestore Security Rules

Copy the rules from `firestore.rules` into your Firebase console's Firestore → Rules tab and deploy them. These rules are required: they enforce that teachers can access only records attached to their own classes, while admins can access all classes.

Alternatively, deploy them with the Firebase CLI:

```bash
firebase deploy --only firestore:rules
```

The `adminEmail` value in `config.js` controls only the UI. For server-side admin access, the same lowercase email must also exist as a document ID in both `allowedUsers` and `admins`.

### 4. Firestore Collections

The app expects these collections (created automatically on first write):

| Collection | Purpose |
|---|---|
| `allowedUsers` | List of authorized teacher emails (doc ID = email) |
| `admins` | List of admin emails (doc ID = email, field: `email`) |
| `classes` | Class documents with `name`, `description`, `teacherEmail` |
| `students` | Student documents with `classId`, `name`, `parentName`, `parentEmail` |
| `homework` | Homework documents with `classId`, `title`, `dueDate`, `status` |
| `homeworkCompletion` | Completion records with `homeworkId`, `studentId`, `classId`; new records use `homeworkId_studentId` as the document ID |
| `emailLog` | Sent email audit log |
| `emailTemplates` | Admin-managed email templates |
| `adminClasses` | Admin-managed class templates |

**First-time setup:** Add the primary admin's email as a document to both `allowedUsers/` and `admins/` collections (via Firebase Console).

### 5. Hosting (Optional)

Deploy as a static site to Firebase Hosting, Vercel, Netlify, or GitHub Pages.

```bash
firebase init hosting
firebase deploy --only hosting
```

## 🧑‍🏫 Usage

1. **Sign in** with your school Google account.
2. **Create a class** from the dashboard.
3. **Add students** — individually, in bulk (names + emails), or import from Excel/CSV.
4. **Add homework** — with title, due date, and optional description, or import from Excel/CSV.
5. **Track progress** — Expand homework items to check off students who completed it, or view the full progress matrix.
6. **Email parents** — Select a homework assignment (optional), pick students, compose a message using templates, and send via Gmail.
7. **Export data** — Download homework lists or progress matrices as Excel files.

## 🔒 Security

- Authentication is handled by Firebase Google Sign-In.
- Access is restricted to emails added to the `allowedUsers` Firestore collection.
- Admins are authorized via the `admins` collection.
- Firestore security rules prevent unauthorized reads/writes and validate document structure.
- Teachers can read and modify only classes they own and the students, homework, completions, and email logs linked to those classes; admins retain school-wide access.
- Completion records are fetched on demand, avoiding a class-wide real-time listener on every class opening.
- Email sending requires explicit Gmail API scope consent and uses the signed-in user's account.

## 📄 License

[MIT](LICENSE) (or your chosen license)

## 🤝 Contributing

Contributions are welcome! Feel free to submit issues or pull requests.

