import React, { Component } from 'react';
import './App.css';
import '../products/style.css';
import {
  Route,
  withRouter,
  Switch
} from 'react-router-dom';

import { getCurrentUser } from '../util/APIUtils';
import { ACCESS_TOKEN } from '../constants';
import ProductCatalog from '../products/components';
import Cart from '../products/cart';
import { readCart, saveCart, addItem, changeQuantity } from '../products/cartState';
import Login from '../user/login/Login';
import Signup from '../user/signup/Signup';
import Profile from '../user/profile/Profile';
import AppHeader from '../common/AppHeader';
import NotFound from '../common/NotFound';
import LoadingIndicator from '../common/LoadingIndicator';
import PrivateRoute from '../common/PrivateRoute';
import Wallet from '../user/wallet/Wallet';

import { Layout, notification } from 'antd';
const { Content } = Layout;


class App extends Component {
  authRequest = 0;
  constructor(props) {
    super(props);
    this.state = {
      cart: [],
      currentUser: null,
      isAuthenticated: false,
      isLoading: true
    }
    this.handleLogout = this.handleLogout.bind(this);
    this.loadCurrentUser = this.loadCurrentUser.bind(this);
    this.handleLogin = this.handleLogin.bind(this);

    notification.config({
      placement: 'topRight',
      top: 70,
      duration: 3,
    });    
  }

  loadCurrentUser() {
    const request = ++this.authRequest;
    this.setState({isLoading: true});
    return getCurrentUser()
    .then(response => {
      if (request !== this.authRequest) return;
      this.setState({
        cart: readCart(response.id),
        currentUser: response,
        isAuthenticated: true,
        isLoading: false
      });
    }).catch(error => {
      if (request !== this.authRequest) return;
      if (error && (error.status === 401 || error.status === 403)) localStorage.removeItem(ACCESS_TOKEN);
      this.setState({
        cart: [], currentUser: null, isAuthenticated: false,
        isLoading: false
      });  
    });
  }

  componentDidMount() {
    this.loadCurrentUser();
  }

  componentWillUnmount() {
    this.authRequest++;
  }

  handleLogout(redirectTo="/", notificationType="success", description="You're successfully logged out.") {
    this.authRequest++;
    localStorage.removeItem(ACCESS_TOKEN);

    this.setState({
      isLoading: false,
      cart: [],
      currentUser: null,
      isAuthenticated: false
    });

    this.props.history.push(redirectTo);
    
    notification[notificationType]({
      message: 'My Store',
      description: description,
    });
  }

  handleLogin() {
    notification.success({
      message: 'My Store',
      description: "You're successfully logged in.",
    });
    this.loadCurrentUser();
    this.props.history.push("/");
  }

  updateCart = transform => {
    const owner = this.state.currentUser;
    if (!owner) return;
    this.setState(state => state.currentUser && state.currentUser.id === owner.id ?
      {cart: transform(state.cart)} : null, () => {
      if (!this.state.currentUser || this.state.currentUser.id !== owner.id) return;
      if (!saveCart(owner.id, this.state.cart)) notification.warning({
        message: 'Cart storage unavailable', description: 'Your cart works for this visit, but may not survive a refresh.'
      });
    });
  };

  render() {
    if(this.state.isLoading) {
      return <LoadingIndicator />
    }
    
    return (
        <Layout className="app-container">
          <AppHeader isAuthenticated={this.state.isAuthenticated} 
            currentUser={this.state.currentUser} 
            onLogout={this.handleLogout} />

          <Content className="app-content">
            <div className="container">
              <Switch>      
                <Route exact path="/" 
                  render={(props) => <ProductCatalog isAuthenticated={this.state.isAuthenticated} 
                  currentUser={this.state.currentUser} onAdd={product => this.updateCart(items => addItem(items, product))} {...props}></ProductCatalog>
                }>
                </Route>
                <Route path="/login" 
                  render={(props) => <Login onLogin={this.handleLogin} {...props} />}></Route>
                <Route path="/signup" component={Signup}></Route>
                <PrivateRoute authenticated={this.state.isAuthenticated} path="/users/:username/wallet" component={Wallet} handleLogout={this.handleLogout}></PrivateRoute>
                {/* <Route path="/users/:username/cart" component={Cart}></Route> */}
                <Route path="/users/:username" 
                  render={(props) => <Profile handleLogout={this.handleLogout} isAuthenticated={this.state.isAuthenticated} currentUser={this.state.currentUser} {...props}  />}>
                </Route>
                <PrivateRoute authenticated={this.state.isAuthenticated} path="/poll/new" component={Cart} items={this.state.cart} onQuantity={(id, delta) => this.updateCart(items => changeQuantity(items, id, delta))} onRemove={id => this.updateCart(items => items.filter(item => item.productId !== id))}></PrivateRoute>
                <Route component={NotFound}></Route>
              </Switch>
            </div>
          </Content>
        </Layout>
    );
  }
}

export default withRouter(App);
