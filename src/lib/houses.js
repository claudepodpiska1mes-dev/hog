// Единый источник статических данных о факультетах для фронтенда (цвета дублируют houses.css,
// русские названия — houses.name_ru в БД). Если когда-нибудь появится возможность админу
// переименовать факультет, читать nameRu отсюда перестанет быть верным — тогда переходить
// на houses.name_ru из БД.
export const HOUSES = {
  gryffindor: { nameRu: 'Гриффиндор', initial: 'Г', primary: '#7f0909', secondary: '#ffc500' },
  slytherin: { nameRu: 'Слизерин', initial: 'С', primary: '#1a472a', secondary: '#aaaaaa' },
  ravenclaw: { nameRu: 'Когтевран', initial: 'К', primary: '#0e1a40', secondary: '#946b2d' },
  hufflepuff: { nameRu: 'Пуффендуй', initial: 'П', primary: '#ecb939', secondary: '#372e29' },
};
