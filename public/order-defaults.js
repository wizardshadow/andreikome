window.ORDER_DEFAULTS={
  recipientEmail:'info@andreiko.me',
  intro:'Приветствую! Сейчас вам будет задано несколько вопросов, и предложены варианты ответов. После того как заполните все поля, мы получим данные и рассчитаем стоимость разработки проекта.',
  introTime:'Ответы на вопросы займут у вас не более пяти минут.',
  startLabel:'Приступить »',
  nextLabel:'Далее',
  submitLabel:'Отправить',
  otherLabel:'Свой вариант',
  successTitle:'Заявка передана',
  successText:'Спасибо. Мы получили ответы и свяжемся с вами после расчёта проекта.',
  questions:[
    {id:'project-type',question:'Какой проект вам нужен?',detailsLabel:'',detailsRequired:false,options:[
      {id:'landing',label:'Лендинг'},{id:'corporate',label:'Корпоративный сайт'},{id:'store',label:'Интернет-магазин'},{id:'brand',label:'Брендинг и айдентика'}
    ]},
    {id:'project-goal',question:'Какую задачу должен решить проект?',detailsLabel:'',detailsRequired:false,options:[
      {id:'sales',label:'Увеличить продажи'},{id:'launch',label:'Запустить новый продукт'},{id:'image',label:'Усилить имидж бренда'},{id:'redesign',label:'Обновить существующий сайт'}
    ]},
    {id:'project-stage',question:'На каком этапе находится проект?',detailsLabel:'',detailsRequired:false,options:[
      {id:'idea',label:'Есть идея'},{id:'materials',label:'Есть тексты и материалы'},{id:'prototype',label:'Есть прототип'},{id:'design',label:'Есть готовый дизайн'}
    ]},
    {id:'timeline',question:'Когда планируете запустить проект?',detailsLabel:'',detailsRequired:false,options:[
      {id:'month',label:'В течение месяца'},{id:'two-months',label:'Через 1–2 месяца'},{id:'quarter',label:'Через 2–3 месяца'},{id:'flexible',label:'Срок обсуждаем'}
    ]},
    {id:'contact',question:'Как с вами связаться?',detailsLabel:'Укажите контакт для связи',detailsRequired:true,options:[
      {id:'telegram',label:'Telegram'},{id:'email',label:'Email'},{id:'phone',label:'Телефон'}
    ]}
  ]
};
