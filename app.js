require('dotenv').config();

var createError = require('http-errors');
var express = require('express');
var path = require('path');
var cookieParser = require('cookie-parser');
var logger = require('morgan');
var session = require('express-session');

var authRouter = require('./routes/auth');
var dashboardRouter = require('./routes/dashboard');
var doctorsRouter = require('./routes/doctors');
var schedulesRouter = require('./routes/schedules');
var sessionsRouter = require('./routes/sessions');
var appointmentsRouter = require('./routes/appointments');
var tokensRouter = require('./routes/tokens');
var patientsRouter = require('./routes/patients');
var medicinesRouter = require('./routes/medicines');
var prescriptionsRouter = require('./routes/prescriptions');
var doctorRouter        = require('./routes/doctor');

var app = express();

app.set('views', path.join(__dirname, 'views'));
app.set('view engine', 'ejs');

app.use(logger('dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

app.use(session({
  secret: 'clinic-cms-secret-2024',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 8 * 60 * 60 * 1000 }
}));

// Make clinic info available in every EJS template as `clinic`
app.use(function(req, res, next) {
  res.locals.clinic = {
    name:      process.env.CLINIC_NAME      || 'City Medical Clinic',
    tagline:   process.env.CLINIC_TAGLINE   || 'Quality Healthcare for All',
    address:   process.env.CLINIC_ADDRESS   || '',
    phone:     process.env.CLINIC_PHONE     || '',
    email:     process.env.CLINIC_EMAIL     || '',
    website:   process.env.CLINIC_WEBSITE   || '',
    timing:    process.env.CLINIC_TIMING    || '',
    validDays: process.env.CLINIC_VALID_DAYS || '30'
  };
  next();
});

app.use('/', authRouter);
app.use('/dashboard', dashboardRouter);
app.use('/doctors', doctorsRouter);
app.use('/schedules', schedulesRouter);
app.use('/sessions', sessionsRouter);
app.use('/appointments', appointmentsRouter);
app.use('/tokens', tokensRouter);
app.use('/patients', patientsRouter);
app.use('/medicines', medicinesRouter);
app.use('/prescriptions', prescriptionsRouter);
app.use('/doctor', doctorRouter);

app.use(function(req, res, next) {
  next(createError(404));
});

app.use(function(err, req, res, next) {
  res.locals.message = err.message;
  res.locals.error = req.app.get('env') === 'development' ? err : {};
  res.status(err.status || 500);
  res.render('error', { message: err.message, error: res.locals.error });
});

module.exports = app;
